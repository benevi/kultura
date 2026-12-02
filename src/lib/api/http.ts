// ============================================================
// KULTURA — Capa HTTP única para los proveedores de catálogo (COD-1, COD-2)
//
// Antes cada cliente (`tmdb.ts`, `rawg.ts`, `anilist.ts`…) tenía su propio
// `fetch → if (!ok) throw → res.json() as T`. Consecuencias que se vieron en
// producción:
//   - Sin plazo máximo: un proveedor colgado mantenía la función ocupada hasta
//     que Vercel la cortaba.
//   - Sin validar la respuesta: si el proveedor cambiaba la forma (RAWG dejó de
//     mandar `metacritic` en los listados), la respuesta "válida" se guardaba
//     una hora y nadie se enteraba.
//   - Sin memoria de fallos: con AniList devolviendo 403 durante días, cada
//     petición de anime lo volvía a intentar antes de ir al respaldo.
//
// `providerFetch` concentra todo eso en un sitio:
//   1. Plazo de 6 s por intento (8 s como máximo, Open Library) y 8 s en total
//      por llamada contando el reintento (`AbortController` + carrera con un
//      temporizador: aunque el proveedor ignore la señal, la petición termina).
//   2. Reintento SOLO ante 5xx, solo si el cliente lo pide (`retries`) y solo
//      si queda presupuesto.
//   3. Contrato con Zod (`schema`, siempre permisivo: `looseObject` y casi todo
//      opcional). Modo `PROVIDER_CONTRACT_MODE`:
//        - `log` (por defecto): si la respuesta no cumple, se avisa (log +
//          Sentry con la etiqueta `provider`) y se sirve igual. Es el modo de
//          la primera semana: un esquema demasiado estricto no puede tumbar
//          producción, solo avisar.
//        - `enforce`: lanza `ProviderContractError` y la respuesta NO se
//          guarda en caché.
//   4. Errores dentro del cuerpo (`checkBody`): ComicVine responde
//      `status_code` ≠ 1 y AniList `errors[]` aun con HTTP 200. Se lanzan y,
//      como cualquier error, no se cachean.
//   5. Circuit breaker por proveedor: 5 fallos en 5 min lo abren 10 min. Con
//      el circuito abierto la petición falla al instante (sin llamar al
//      proveedor) y el que llama salta a su respaldo (anime → TMDB). Al abrirse
//      se avisa a Sentry con la etiqueta `provider`. Un 429 con `Retry-After`
//      (fase 8.5, F5c: WDQS lo pide y puede vetar a quien lo ignora) abre el
//      circuito al menos ese plazo (tope de un día): nadie vuelve a llamar
//      antes, y luego una sola prueba.
//   6. Caché: `unstable_cache` alrededor de TODO lo anterior, de modo que solo
//      se guarda lo que ha pasado las comprobaciones (`unstable_cache` no
//      guarda rechazos). Fuera de Next (tests, scripts de contrato) no hay
//      caché incremental y se llama directamente.
//   7. User-Agent único con la URL real del proyecto y, si existe,
//      `PROVIDER_CONTACT` (D-18). Nunca un dominio ajeno.
//   8. Cupos (ROJO-9): cada petición real suma en un contador por proveedor
//      (RAWG 20.000/mes, ComicVine 200/h por recurso), compartido entre
//      instancias si hay Upstash, y se avisa a Sentry al 80 % y al 100 %.
//
// El estado del breaker vive en memoria de cada instancia. En Vercel una
// instancia caliente atiende muchas peticiones seguidas, que es justo el caso
// que importa (una ráfaga contra un proveedor caído); un estado compartido
// entre instancias necesitaría Redis y se puede añadir sin cambiar la API.
// ============================================================

import { unstable_cache } from "next/cache";
import type { ZodType } from "zod";
import { createLogger, flushSentryInBackground } from "@/lib/logger";
import { PROVIDER_REVALIDATE_SECONDS } from "@/lib/api/fetch-cache";
import { isNextDynamicUsage, markRedisDown, redisAvailable, redisExec } from "@/lib/rate-limit";

const log = createLogger("providers");

// ── Proveedores ───────────────────────────────────────────────────────────────

export const PROVIDER_IDS = [
  "tmdb",
  "rawg",
  "anilist",
  "comicvine",
  "mangadex",
  "openlibrary",
  "googlebooks",
  "steam",
  "wikidata",
] as const;

export type ProviderId = (typeof PROVIDER_IDS)[number];

// ── Parámetros ────────────────────────────────────────────────────────────────

/** Plazo por defecto de cada intento. */
export const PROVIDER_TIMEOUT_MS = 6000;

/**
 * Plazo máximo que un cliente puede pedir para un intento (Open Library usa
 * 8 s: su búsqueda de catálogo es la más pesada y con 6 s sus picos lentos
 * abrirían el circuito sin estar caído).
 */
export const PROVIDER_MAX_TIMEOUT_MS = 8000;

/**
 * Presupuesto TOTAL de una llamada, reintento y espera incluidos. Sin él, un
 * cliente con reintento (AniList, Jikan) podía tardar 6 s + 0,4 s + 6 s. Con
 * él: el segundo intento solo usa lo que quede, y si queda menos de
 * `MIN_RETRY_BUDGET_MS` no se reintenta (un intento de medio segundo solo
 * gastaría cupo).
 */
export const PROVIDER_TOTAL_BUDGET_MS = 8000;
const MIN_RETRY_BUDGET_MS = 1000;

/** Fallos dentro de la ventana que abren el circuito. */
export const CIRCUIT_FAILURE_THRESHOLD = 5;
/** Ventana en la que se cuentan los fallos. */
export const CIRCUIT_WINDOW_MS = 5 * 60_000;
/** Tiempo que el circuito se queda abierto antes de dejar pasar una prueba. */
export const CIRCUIT_OPEN_MS = 10 * 60_000;

/** 5xx que merece la pena reintentar: fallos del servidor del proveedor. */
const DEFAULT_RETRY_ON: ReadonlySet<number> = new Set([500, 502, 503, 504]);
const DEFAULT_RETRY_DELAY_MS = 400;

/** Un aviso de contrato en modo `log` como mucho cada 10 min por endpoint. */
const CONTRACT_REPORT_INTERVAL_MS = 10 * 60_000;

/** URL pública por defecto (la de producción) para el User-Agent. */
const DEFAULT_SITE_URL = "https://kulturaapp.vercel.app";

// ── Errores ───────────────────────────────────────────────────────────────────

export type ProviderErrorKind =
  | "http"
  | "network"
  | "timeout"
  | "contract"
  | "upstream"
  | "circuit_open"
  /** Lo canceló quien llamaba (`signal`): no dice nada de la salud del proveedor. */
  | "aborted";

/**
 * Fallo de un proveedor con el `status` accesible (mismo patrón que
 * `JikanError`/`AniListError`): quien lo captura distingue cuota (429), caída
 * (5xx) o contrato roto sin leer el mensaje con una regex.
 */
export class ProviderError extends Error {
  readonly provider: ProviderId;
  readonly kind: ProviderErrorKind;
  readonly status?: number;
  /** Plazo de `Retry-After` de un 429, en ms (ver `RETRY_AFTER_MAX_MS`). */
  readonly retryAfterMs?: number;

  constructor(
    provider: ProviderId,
    kind: ProviderErrorKind,
    message: string,
    options: { status?: number; cause?: unknown; retryAfterMs?: number } = {}
  ) {
    super(message, options.cause !== undefined ? { cause: options.cause } : undefined);
    this.name = "ProviderError";
    this.provider = provider;
    this.kind = kind;
    this.status = options.status;
    if (options.retryAfterMs !== undefined) this.retryAfterMs = options.retryAfterMs;
  }
}

/**
 * Como mucho se respeta un día de `Retry-After`: un valor absurdo (o mal
 * escrito por el proveedor) no deja la ficha sin ese proveedor una semana.
 */
export const RETRY_AFTER_MAX_MS = 24 * 3600_000;

/**
 * `Retry-After` en ms: segundos («120») o fecha HTTP. `undefined` si falta, no
 * se entiende o ya pasó. Con tope de `RETRY_AFTER_MAX_MS`.
 */
export function parseRetryAfter(value: string | null | undefined, now = Date.now()): number | undefined {
  const raw = value?.trim();
  if (!raw) return undefined;
  let ms: number;
  if (/^\d+$/.test(raw)) ms = Number(raw) * 1000;
  else {
    const at = Date.parse(raw);
    if (!Number.isFinite(at)) return undefined;
    ms = at - now;
  }
  if (!Number.isFinite(ms) || ms <= 0) return undefined;
  return Math.min(ms, RETRY_AFTER_MAX_MS);
}

/** El `Retry-After` de un 429 que lleva el error (también en las clases de cada cliente). */
function retryAfterOf(e: unknown): number | undefined {
  const status = (e as { status?: unknown } | null)?.status;
  const ms = (e as { retryAfterMs?: unknown } | null)?.retryAfterMs;
  return status === 429 && typeof ms === "number" && ms > 0 ? ms : undefined;
}

/** La respuesta no cumple el contrato mínimo (solo se lanza en modo `enforce`). */
export class ProviderContractError extends ProviderError {
  readonly issues: string[];

  constructor(provider: ProviderId, label: string, issues: string[]) {
    super(
      provider,
      "contract",
      `${provider} ${label} → contrato roto: ${issues.slice(0, 3).join("; ")}`
    );
    this.name = "ProviderContractError";
    this.issues = issues;
  }
}

/** Circuito abierto: no se ha llamado al proveedor. El que llama usa su respaldo. */
export class ProviderUnavailableError extends ProviderError {
  readonly retryAt: number;

  constructor(provider: ProviderId, retryAt: number) {
    super(provider, "circuit_open", `${provider} → circuito abierto`, { status: 503 });
    this.name = "ProviderUnavailableError";
    this.retryAt = retryAt;
  }
}

// ── Configuración en tiempo de ejecución ──────────────────────────────────────

export type ProviderContractMode = "log" | "enforce";

/** `enforce` solo si se pide explícitamente; cualquier otro valor es `log`. */
export function providerContractMode(): ProviderContractMode {
  return process.env.PROVIDER_CONTRACT_MODE?.trim().toLowerCase() === "enforce"
    ? "enforce"
    : "log";
}

/** Deja solo caracteres imprimibles válidos en una cabecera (y sin paréntesis). */
function headerSafe(value: string): string {
  return value.replace(/[^\x20-\x7E]/g, "").replace(/[()]/g, "").trim();
}

/**
 * User-Agent único para todos los proveedores (D-18 / ROJO-11). Lleva la URL
 * real del proyecto y un contacto, para que un proveedor que vea abuso
 * escriba a quien corresponde: `PROVIDER_CONTACT` si está configurado y, si
 * no, la página `/es/legal` del propio sitio (contacto y canal de retirada).
 * La política de User-Agent de Wikimedia lo exige y admite una web; nunca un
 * correo personal (decisión de Víctor, 24-11-2026).
 */
export function providerUserAgent(): string {
  const rawSite = process.env.NEXT_PUBLIC_SITE_URL?.trim() || DEFAULT_SITE_URL;
  const site = headerSafe(rawSite).replace(/\/+$/, "") || DEFAULT_SITE_URL;
  const contact = headerSafe(process.env.PROVIDER_CONTACT ?? "") || `${site}/es/legal`;
  return `KULTURA/1.0 (+${site}; ${contact})`;
}

// ── Avisos (log + Sentry con etiqueta `provider`) ─────────────────────────────

function reportIncident(
  provider: ProviderId,
  kind: string,
  message: string,
  extra?: Record<string, unknown>
): void {
  // En el MENSAJE y no solo en el contexto: el visor de logs de Vercel colapsa
  // `context:{…}` (ver `api/health`).
  log.warn(message, { provider, kind, ...extra });
  if (!process.env.NEXT_PUBLIC_SENTRY_DSN) return;
  import("@sentry/nextjs")
    .then((Sentry) => {
      Sentry.captureMessage(message, {
        level: "warning",
        tags: { provider, provider_incident: kind },
        extra,
      });
      flushSentryInBackground(Sentry);
    })
    .catch(() => {
      // Sentry no disponible: el aviso ya está en el log.
    });
}

const lastContractReport = new Map<string, number>();

function reportContractViolation(
  provider: ProviderId,
  label: string,
  issues: string[],
  mode: ProviderContractMode
): void {
  const key = `${provider} ${label}`;
  const now = Date.now();
  const last = lastContractReport.get(key);
  if (last !== undefined && now - last < CONTRACT_REPORT_INTERVAL_MS) return;
  lastContractReport.set(key, now);
  reportIncident(
    provider,
    "contract",
    `proveedor ${provider} ${label}: la respuesta no cumple el contrato (modo ${mode}) · ${issues
      .slice(0, 3)
      .join("; ")}`,
    { label, issues: issues.slice(0, 10), mode }
  );
}

// ── Circuit breaker ───────────────────────────────────────────────────────────

type CircuitStateName = "closed" | "open" | "half-open";

interface CircuitState {
  failures: number[];
  openUntil: number;
  /** Tras abrirse y vencer el plazo, la siguiente petición es una prueba. */
  halfOpen: boolean;
  probeInFlight: boolean;
}

const circuits = new Map<ProviderId, CircuitState>();

function circuitFor(provider: ProviderId): CircuitState {
  let state = circuits.get(provider);
  if (!state) {
    state = { failures: [], openUntil: 0, halfOpen: false, probeInFlight: false };
    circuits.set(provider, state);
  }
  return state;
}

/** Estado del circuito de un proveedor (para `/api/health?deep=1`). */
export function providerCircuitState(provider: ProviderId): CircuitStateName {
  const state = circuits.get(provider);
  if (!state) return "closed";
  if (state.openUntil > Date.now()) return "open";
  return state.halfOpen ? "half-open" : "closed";
}

/** Vacía el estado de los circuitos y de los avisos. Pensado para los tests. */
export function resetProviderCircuits(): void {
  circuits.clear();
  lastContractReport.clear();
}

/**
 * ¿Este error dice algo de la SALUD del proveedor? Un 404 o un 400 son
 * respuestas normales (título inexistente, consulta mal formada) y no deben
 * abrir el circuito; una caída, un plazo agotado, una cuota o un bloqueo sí.
 */
export function isProviderHealthFailure(e: unknown): boolean {
  if (e instanceof ProviderUnavailableError) return false;
  if (e instanceof ProviderError && e.kind === "aborted") return false;
  if (e instanceof ProviderError && e.kind !== "http" && e.kind !== "upstream") {
    return true; // network, timeout, contract
  }
  const status = (e as { status?: unknown } | null)?.status;
  if (typeof status === "number") {
    return status >= 500 || status === 401 || status === 403 || status === 429;
  }
  // Sin status y sin tipo conocido (p. ej. un TypeError de red sin envolver).
  return !(e instanceof ProviderError);
}

function beforeCall(provider: ProviderId): { probe: boolean } {
  const state = circuitFor(provider);
  const now = Date.now();
  if (state.openUntil > now) {
    throw new ProviderUnavailableError(provider, state.openUntil);
  }
  if (state.halfOpen) {
    // Solo una prueba a la vez: el resto sigue yendo al respaldo.
    if (state.probeInFlight) throw new ProviderUnavailableError(provider, now);
    state.probeInFlight = true;
    return { probe: true };
  }
  return { probe: false };
}

function onSuccess(provider: ProviderId, probe: boolean): void {
  const state = circuitFor(provider);
  if (probe) {
    state.probeInFlight = false;
    state.halfOpen = false;
    log.info(`proveedor ${provider}: circuito cerrado, vuelve a responder`, { provider });
  }
  state.failures = [];
}

function onFailure(provider: ProviderId, probe: boolean, e: unknown, opts: ProviderFetchOptions = {}): void {
  const state = circuitFor(provider);
  if (probe) state.probeInFlight = false;
  // Cancelada por quien llama: no se sabe nada del proveedor. Si era la
  // prueba, solo se libera (sigue half-open y la siguiente petición prueba).
  if (e instanceof ProviderError && e.kind === "aborted") return;
  // Plazo corto propio de quien llama (Cal0d): tampoco dice que esté caído.
  // Igual que una cancelación: no suma y, si era la prueba, solo la libera.
  if (opts.timeoutCountsForCircuit === false && e instanceof ProviderError && e.kind === "timeout") return;
  if (!isProviderHealthFailure(e)) {
    // Respuesta normal (404…): si era la prueba, el proveedor está vivo.
    if (probe) state.halfOpen = false;
    return;
  }
  const now = Date.now();
  // Un 429 con `Retry-After` (WDQS lo manda; ignorarlo puede costar un veto):
  // nadie vuelve a llamar a ese proveedor hasta que pase el plazo.
  const retryAfter = retryAfterOf(e);
  if (retryAfter !== undefined) {
    holdFor(provider, state, now, retryAfter);
    return;
  }
  if (probe) {
    open(provider, state, now, e, "la prueba ha vuelto a fallar");
    return;
  }
  state.failures = state.failures.filter((t) => now - t < CIRCUIT_WINDOW_MS);
  state.failures.push(now);
  if (state.failures.length >= CIRCUIT_FAILURE_THRESHOLD) {
    open(provider, state, now, e, `${state.failures.length} fallos en 5 min`);
  }
}

/** Abre el circuito al menos `ms` (el `Retry-After` de un 429); luego, una prueba. */
function holdFor(provider: ProviderId, state: CircuitState, now: number, ms: number): void {
  const until = now + ms;
  if (until <= state.openUntil) return;
  state.openUntil = until;
  state.halfOpen = true;
  state.failures = [];
  reportIncident(
    provider,
    "rate_limited",
    `proveedor ${provider}: 429 con Retry-After de ${Math.ceil(ms / 1000)} s; sin llamadas hasta entonces`,
    { until: new Date(until).toISOString() }
  );
}

function open(
  provider: ProviderId,
  state: CircuitState,
  now: number,
  e: unknown,
  why: string
): void {
  state.openUntil = now + CIRCUIT_OPEN_MS;
  state.halfOpen = true;
  state.failures = [];
  const detail = e instanceof Error ? `${e.name}: ${e.message}` : String(e);
  reportIncident(
    provider,
    "circuit_open",
    `proveedor ${provider}: circuito abierto 10 min (${why}) · ${detail}`,
    { why, until: new Date(state.openUntil).toISOString() }
  );
}

// ── Cupos de los proveedores (ROJO-9, D-17) ───────────────────────────────────
//
// Cada petición REAL (las que sirve la caché no llegan aquí) suma en un
// contador por proveedor y periodo. Al cruzar el 80 % del cupo se avisa a
// Sentry (etiqueta `provider`, incidente `quota`) y al agotarlo otra vez con
// nivel error. Nunca se bloquea una petición: el cupo lo hace cumplir el
// proveedor (429); esto existe para enterarse ANTES.
//
// El contador vive en Upstash Redis si está configurado (el mismo que el
// límite de peticiones, `rate-limit.ts`), así que suma todas las instancias
// de Vercel; sin Redis, cuenta en memoria de la instancia (orientativo: una
// instancia nueva empieza de cero). Contar nunca retrasa la petición: la
// escritura en Redis va en paralelo y sus fallos se ignoran.

export type QuotaPeriod = "hour" | "month";

export interface ProviderQuota {
  /** Peticiones permitidas por periodo (y por recurso si `perResource`). */
  limit: number;
  period: QuotaPeriod;
  /** ComicVine limita POR RECURSO (`issues`, `volumes`, `search`…). */
  perResource?: boolean;
}

/**
 * Cupos conocidos de los planes gratuitos (ROJO §3):
 *   - RAWG: 20.000 peticiones al mes.
 *   - ComicVine: 200 peticiones por recurso y hora.
 * El resto no publica un cupo fijo (o es por segundo y lo cubre el breaker).
 */
export const PROVIDER_QUOTAS: Partial<Record<ProviderId, ProviderQuota>> = {
  rawg: { limit: 20_000, period: "month" },
  comicvine: { limit: 200, period: "hour", perResource: true },
};

/** Fracción del cupo a partir de la que se avisa. */
export const QUOTA_ALERT_RATIO = 0.8;

/** Clave del periodo en UTC: `2026-10` (mes) o `2026-10-22T14` (hora). */
export function quotaPeriodKey(period: QuotaPeriod, now = Date.now()): string {
  const iso = new Date(now).toISOString();
  return period === "month" ? iso.slice(0, 7) : iso.slice(0, 13);
}

/** Segundos que una clave de periodo debe vivir en Redis (con margen). */
function quotaTtlSeconds(period: QuotaPeriod): number {
  return period === "month" ? 32 * 24 * 3600 : 2 * 3600;
}

/**
 * Recurso de ComicVine a partir de la URL: `/api/issues/` → `issues`,
 * `/api/issue/4000-1/` → `issue`, `/api/search/` → `search`.
 */
export function quotaResource(provider: ProviderId, url: string): string {
  if (!PROVIDER_QUOTAS[provider]?.perResource) return "all";
  try {
    const parts = new URL(url).pathname.split("/").filter(Boolean);
    const i = parts.indexOf("api");
    return (i >= 0 ? parts[i + 1] : parts[0]) || "all";
  } catch {
    return "all";
  }
}

/** Uso conocido por clave `proveedor:recurso:periodo` (memoria o último valor de Redis). */
const quotaUsage = new Map<string, number>();
/** Umbrales ya avisados en esta instancia (`clave|80` / `clave|100`). */
const quotaAlerted = new Set<string>();
/** Escrituras en Redis en curso (los tests las esperan con `flushProviderQuota`). */
const quotaTasks = new Set<Promise<void>>();

function quotaKey(provider: ProviderId, resource: string, period: QuotaPeriod, now: number): string {
  return `${provider}:${resource}:${quotaPeriodKey(period, now)}`;
}

/** Avisa al cruzar el 80 % y el 100 %, una sola vez por umbral y periodo. */
function checkQuotaThresholds(
  provider: ProviderId,
  resource: string,
  key: string,
  quota: ProviderQuota,
  before: number,
  after: number
): void {
  const thresholds: [number, string][] = [
    [Math.ceil(quota.limit * QUOTA_ALERT_RATIO), "80"],
    [quota.limit, "100"],
  ];
  for (const [value, name] of thresholds) {
    if (before >= value || after < value) continue;
    const memo = `${key}|${name}`;
    if (quotaAlerted.has(memo)) continue;
    quotaAlerted.add(memo);
    const where = resource === "all" ? "" : ` (recurso ${resource})`;
    const per = quota.period === "month" ? "este mes" : "esta hora";
    reportIncident(
      provider,
      "quota",
      `proveedor ${provider}${where}: ${after} de ${quota.limit} peticiones ${per} (${name} % del cupo)`,
      { resource, used: after, limit: quota.limit, period: quotaPeriodKey(quota.period) }
    );
  }
}

/**
 * Suma una petición real al contador del proveedor. Síncrono en memoria; si
 * hay Redis, además suma allí en segundo plano y toma su cuenta (la de todas
 * las instancias) como la buena.
 */
export function recordProviderCall(provider: ProviderId, url: string, now = Date.now()): void {
  const quota = PROVIDER_QUOTAS[provider];
  if (!quota) return;
  const resource = quotaResource(provider, url);
  const key = quotaKey(provider, resource, quota.period, now);

  // Durante `next build` no se escribe en Redis: una petición `no-store`
  // dentro de un render estático no debe decidir nada de la página.
  const redis = process.env.NEXT_PHASE === "phase-production-build" ? null : redisAvailable(now);
  if (!redis) {
    const before = quotaUsage.get(key) ?? 0;
    quotaUsage.set(key, before + 1);
    checkQuotaThresholds(provider, resource, key, quota, before, before + 1);
    return;
  }

  const task = redisExec(
    [
      ["INCR", `kultura:quota:${key}`],
      ["EXPIRE", `kultura:quota:${key}`, quotaTtlSeconds(quota.period)],
    ],
    redis
  )
    .then(([count]) => {
      const after = Number(count);
      if (!Number.isFinite(after)) return;
      quotaUsage.set(key, after);
      // INCR devuelve valores consecutivos: solo UNA instancia ve el cruce.
      checkQuotaThresholds(provider, resource, key, quota, after - 1, after);
    })
    .catch((e) => {
      // Redis caído: se cuenta en memoria para no perder la señal del todo.
      // La señal de render dinámico de Next no es un Redis caído: no apaga el
      // límite distribuido (ver `rawFetch` en rate-limit.ts).
      if (!isNextDynamicUsage(e)) markRedisDown();
      const before = quotaUsage.get(key) ?? 0;
      quotaUsage.set(key, before + 1);
      checkQuotaThresholds(provider, resource, key, quota, before, before + 1);
    })
    .finally(() => {
      quotaTasks.delete(task);
    });
  quotaTasks.add(task);
}

/**
 * Fracción del cupo usada en el periodo actual (0 si no hay cupo o no se ha
 * contado nada). Es lo que sabe ESTA instancia: con Redis, la última cuenta
 * global que vio; sin él, la suya.
 */
export function providerQuotaUsage(
  provider: ProviderId,
  resource = "all",
  now = Date.now()
): number {
  const quota = PROVIDER_QUOTAS[provider];
  if (!quota) return 0;
  const used = quotaUsage.get(quotaKey(provider, resource, quota.period, now)) ?? 0;
  return used / quota.limit;
}

/** ¿Ha pasado el proveedor (o su recurso) del 80 % del cupo en este periodo? */
export function isProviderQuotaHot(provider: ProviderId, resource = "all", now = Date.now()): boolean {
  return providerQuotaUsage(provider, resource, now) >= QUOTA_ALERT_RATIO;
}

/** Espera a las escrituras pendientes en Redis. Pensado para los tests. */
export async function flushProviderQuota(): Promise<void> {
  await Promise.all(Array.from(quotaTasks));
}

/** Fija el uso de un periodo (simular un mes ya gastado). Solo para tests. */
export function _setProviderQuotaUsageForTests(
  provider: ProviderId,
  used: number,
  resource = "all",
  now = Date.now()
): void {
  const quota = PROVIDER_QUOTAS[provider];
  if (!quota) return;
  quotaUsage.set(quotaKey(provider, resource, quota.period, now), used);
}

/** Vacía contadores y avisos de cupo. Pensado para los tests. */
export function resetProviderQuota(): void {
  quotaUsage.clear();
  quotaAlerted.clear();
}

// ── providerFetch ─────────────────────────────────────────────────────────────

export interface ProviderFetchOptions {
  /** Contrato mínimo de la respuesta (permisivo: `looseObject`, casi todo opcional). */
  schema?: ZodType;
  /** Plazo por intento: por defecto `PROVIDER_TIMEOUT_MS`, como máximo `PROVIDER_MAX_TIMEOUT_MS`. */
  timeoutMs?: number;
  /** Reintentos ante 5xx (por defecto 0). */
  retries?: number;
  retryDelayMs?: number;
  retryOn?: ReadonlySet<number>;
  /** `false` = sin caché. Por defecto, una hora en la caché de datos de Next. */
  cache?: false | { revalidate: number };
  method?: "GET" | "POST";
  headers?: Record<string, string>;
  body?: string;
  /** Error a lanzar ante un HTTP no-ok (conserva las clases de cada cliente). */
  httpError?: (status: number) => Error;
  /** Errores que el proveedor manda DENTRO de un 200 (GraphQL, ComicVine). */
  checkBody?: (json: unknown) => void;
  /** Nombre del endpoint para logs (nunca la URL: lleva claves). */
  label?: string;
  /**
   * Cancelación desde quien llama (p. ej. la petición que pierde una carrera
   * de respaldo). Una cancelación lanza `kind: "aborted"`, que no cuenta para
   * el circuit breaker ni se cachea.
   */
  signal?: AbortSignal;
  /**
   * Fase 8.5 Cal0d: `false` = agotar ESTE plazo no cuenta para el circuit
   * breaker. Para quien pide un plazo más corto que el general por su propia
   * prisa (el calendario, 2,5 s): que su impaciencia no cierre el proveedor a
   * toda la app. Las caídas de verdad (5xx, red, 429…) sí cuentan.
   */
  timeoutCountsForCircuit?: boolean;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function labelFor(url: string, opts: ProviderFetchOptions): string {
  if (opts.label) return opts.label;
  try {
    return new URL(url).pathname;
  } catch {
    return "?";
  }
}

function formatIssues(error: unknown): string[] {
  const issues = (error as { issues?: { path: PropertyKey[]; message: string }[] })?.issues;
  if (!Array.isArray(issues)) return [String(error)];
  return issues.map(
    (i) => `${i.path.map(String).join(".") || "(raíz)"}: ${i.message}`
  );
}

/** Un intento: fetch + lectura del cuerpo, todo dentro del plazo. */
async function attemptOnce(
  provider: ProviderId,
  url: string,
  label: string,
  opts: ProviderFetchOptions,
  timeoutMs: number
): Promise<{ ok: true; json: unknown } | { ok: false; status: number; retryAfterMs?: number }> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let onCallerAbort: (() => void) | undefined;
  const cancelled = new Promise<never>((_, reject) => {
    const external = opts.signal;
    if (!external) return;
    onCallerAbort = () => {
      controller.abort();
      reject(new ProviderError(provider, "aborted", `${provider} ${label} → cancelada`));
    };
    if (external.aborted) onCallerAbort();
    else external.addEventListener("abort", onCallerAbort, { once: true });
  });
  cancelled.catch(() => {});
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      controller.abort();
      reject(
        new ProviderError(provider, "timeout", `${provider} ${label} → sin respuesta en ${timeoutMs} ms`)
      );
    }, timeoutMs);
  });

  const request = (async () => {
    const init: RequestInit & { next?: { revalidate: number } } = {
      method: opts.method ?? "GET",
      headers: { Accept: "application/json", ...opts.headers, "User-Agent": providerUserAgent() },
      signal: controller.signal,
    };
    if (opts.body !== undefined) init.body = opts.body;
    // Dentro de `unstable_cache` Next fuerza no-store en el fetch interno; el
    // `revalidate` solo evita que, fuera de él, el fetch se marque dinámico.
    // Next 15 ya no cachea `fetch` por defecto: la caché va siempre explícita,
    // también el "sin caché" de las sondas de salud.
    if (opts.cache !== false) {
      init.next = { revalidate: opts.cache?.revalidate ?? PROVIDER_REVALIDATE_SECONDS };
    } else {
      init.cache = "no-store";
    }
    let res: Response;
    // ROJO-9: cada intento real gasta cupo del proveedor (también el que
    // falla o se agota el plazo), así que se cuenta antes de salir.
    recordProviderCall(provider, url);
    try {
      res = await fetch(url, init);
    } catch (e) {
      if (e instanceof ProviderError) throw e;
      throw new ProviderError(provider, "network", `${provider} ${label} → error de red`, { cause: e });
    }
    if (!res.ok) {
      const retryAfterMs = res.status === 429 ? parseRetryAfter(res.headers?.get?.("retry-after")) : undefined;
      return { ok: false as const, status: res.status, ...(retryAfterMs ? { retryAfterMs } : {}) };
    }
    try {
      return { ok: true as const, json: (await res.json()) as unknown };
    } catch (e) {
      throw new ProviderError(provider, "contract", `${provider} ${label} → la respuesta no es JSON`, {
        status: res.status,
        cause: e,
      });
    }
  })();

  try {
    return await Promise.race([request, timeout, cancelled]);
  } finally {
    clearTimeout(timer);
    if (onCallerAbort) opts.signal?.removeEventListener("abort", onCallerAbort);
    // Si ganó el plazo, el fetch abortado rechazará más tarde: que no quede
    // como rechazo sin capturar.
    request.catch(() => {});
  }
}

async function fetchAndValidate<T>(
  provider: ProviderId,
  url: string,
  opts: ProviderFetchOptions
): Promise<T> {
  const label = labelFor(url, opts);
  const timeoutMs = Math.min(opts.timeoutMs ?? PROVIDER_TIMEOUT_MS, PROVIDER_MAX_TIMEOUT_MS);
  const deadline = Date.now() + PROVIDER_TOTAL_BUDGET_MS;
  const retries = Math.max(0, opts.retries ?? 0);
  const retryOn = opts.retryOn ?? DEFAULT_RETRY_ON;

  let lastStatus = 0;
  let lastRetryAfter: number | undefined;
  for (let attempt = 0; attempt <= retries; attempt++) {
    if (attempt > 0) {
      if (opts.signal?.aborted) break;
      const delay = opts.retryDelayMs ?? DEFAULT_RETRY_DELAY_MS;
      if (deadline - Date.now() - delay < MIN_RETRY_BUDGET_MS) break;
      await sleep(delay);
    }
    const budget = Math.min(timeoutMs, deadline - Date.now());
    const result = await attemptOnce(provider, url, label, opts, budget);
    if (result.ok) {
      opts.checkBody?.(result.json);
      if (opts.schema) {
        const parsed = opts.schema.safeParse(result.json);
        if (!parsed.success) {
          const mode = providerContractMode();
          const issues = formatIssues(parsed.error);
          reportContractViolation(provider, label, issues, mode);
          if (mode === "enforce") throw new ProviderContractError(provider, label, issues);
        }
      }
      // Se devuelve el JSON tal cual (no la salida de Zod): el contrato vigila,
      // no transforma. Así el modo `log` es exactamente el comportamiento previo.
      return result.json as T;
    }
    lastStatus = result.status;
    lastRetryAfter = result.retryAfterMs;
    if (!retryOn.has(result.status)) break;
  }
  const error =
    opts.httpError?.(lastStatus) ??
    new ProviderError(provider, "http", `${provider} ${label} → ${lastStatus}`, {
      status: lastStatus,
      ...(lastRetryAfter ? { retryAfterMs: lastRetryAfter } : {}),
    });
  // Las clases de cada cliente (AniListError…) también llevan el plazo.
  if (lastRetryAfter && !(error instanceof ProviderError)) {
    Object.defineProperty(error, "retryAfterMs", { value: lastRetryAfter, enumerable: false });
  }
  throw error;
}

async function guarded<T>(
  provider: ProviderId,
  url: string,
  opts: ProviderFetchOptions
): Promise<T> {
  const { probe } = beforeCall(provider);
  try {
    const value = await fetchAndValidate<T>(provider, url, opts);
    onSuccess(provider, probe);
    return value;
  } catch (e) {
    onFailure(provider, probe, e, opts);
    throw e;
  }
}

function isMissingIncrementalCache(e: unknown): boolean {
  return e instanceof Error && e.message.includes("incrementalCache missing");
}

/**
 * Pide JSON a un proveedor con plazo, contrato, breaker y caché.
 *
 * Solo se cachea lo que ha pasado todas las comprobaciones: los errores (HTTP,
 * plazo, cuerpo con error, contrato en modo `enforce`) se lanzan dentro de
 * `unstable_cache`, que no guarda rechazos.
 */
export async function providerFetch<T>(
  provider: ProviderId,
  url: string,
  opts: ProviderFetchOptions = {}
): Promise<T> {
  const run = () => guarded<T>(provider, url, opts);
  if (opts.cache === false) return run();

  const revalidate = opts.cache?.revalidate ?? PROVIDER_REVALIDATE_SECONDS;
  const cached = unstable_cache(run, ["provider-fetch-v1", provider, opts.method ?? "GET", url, opts.body ?? ""], {
    revalidate,
    tags: [`provider:${provider}`],
  });
  try {
    return await cached();
  } catch (e) {
    // Fuera de Next (tests, scripts de contrato) no existe la caché
    // incremental: se llama directamente, sin caché.
    if (isMissingIncrementalCache(e)) return run();
    throw e;
  }
}
