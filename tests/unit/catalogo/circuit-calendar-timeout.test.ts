// ============================================================
// KULTURA — Fase 8.5 Cal0d: los plazos cortos del calendario no abren el
// circuito común
//
// El calendario pide a TMDB con 2,5 s (sources.ts) para no hacer esperar la
// página; la ficha y Descubrir, con 6 s. Antes cinco respuestas de 3 s en el
// calendario abrían el circuito de TMDB 10 min para toda la app en esa
// instancia. Con `timeoutCountsForCircuit: false` ese plazo propio no suma;
// las caídas de verdad (5xx, red) siguen contando.
// ============================================================

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { cacheStore, fakeUnstableCache } from "../providers/cache-mock";

vi.mock("next/cache", () => ({ unstable_cache: fakeUnstableCache }));
vi.mock("@sentry/nextjs", () => ({ captureMessage: vi.fn() }));

import {
  providerFetch,
  providerCircuitState,
  resetProviderCircuits,
  ProviderError,
  CIRCUIT_FAILURE_THRESHOLD,
  CIRCUIT_OPEN_MS,
} from "@/lib/api/http";
import { fetchTmdbTv, CALENDAR_PROVIDER_TIMEOUT_MS } from "@/lib/calendar/sources";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

/** El proveedor no contesta nunca (hasta que el plazo aborta la petición). */
function hang() {
  vi.mocked(fetch).mockImplementation(
    (_u, init) =>
      new Promise<Response>((_, reject) =>
        init?.signal?.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")))
      )
  );
}

async function timeoutOnce(url: string, countsForCircuit: boolean | undefined) {
  const p = providerFetch("tmdb", url, {
    cache: false,
    timeoutMs: 2500,
    ...(countsForCircuit === undefined ? {} : { timeoutCountsForCircuit: countsForCircuit }),
  }).catch((e) => e);
  await vi.advanceTimersByTimeAsync(2500);
  const err = await p;
  expect(err).toBeInstanceOf(ProviderError);
  expect((err as ProviderError).kind).toBe("timeout");
}

describe("Cal0d: plazo propio y circuit breaker", () => {
  beforeEach(() => {
    resetProviderCircuits();
    cacheStore.clear();
    vi.useFakeTimers();
    vi.stubGlobal("fetch", vi.fn());
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.spyOn(console, "info").mockImplementation(() => {});
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("sin la opción (como hasta ahora), cinco plazos agotados abren el circuito", async () => {
    hang();
    for (let i = 0; i < CIRCUIT_FAILURE_THRESHOLD; i++) await timeoutOnce(`https://api.themoviedb.org/3/a/${i}`, undefined);
    expect(providerCircuitState("tmdb")).toBe("open");
  });

  it("con timeoutCountsForCircuit: false, ni cinco ni diez lo abren", async () => {
    hang();
    for (let i = 0; i < CIRCUIT_FAILURE_THRESHOLD * 2; i++) await timeoutOnce(`https://api.themoviedb.org/3/b/${i}`, false);
    expect(providerCircuitState("tmdb")).toBe("closed");
  });

  it("las caídas de verdad sí cuentan aunque se pida la opción", async () => {
    vi.mocked(fetch).mockImplementation(async () => json({}, 503));
    for (let i = 0; i < CIRCUIT_FAILURE_THRESHOLD; i++) {
      await providerFetch("tmdb", `https://api.themoviedb.org/3/c/${i}`, {
        cache: false,
        timeoutCountsForCircuit: false,
      }).catch(() => {});
    }
    expect(providerCircuitState("tmdb")).toBe("open");
  });

  it("si la prueba half-open agota el plazo propio, se libera sin reabrir ni cerrar", async () => {
    vi.mocked(fetch).mockImplementation(async () => json({}, 503));
    for (let i = 0; i < CIRCUIT_FAILURE_THRESHOLD; i++) {
      await providerFetch("tmdb", `https://api.themoviedb.org/3/d/${i}`, { cache: false }).catch(() => {});
    }
    vi.setSystemTime(Date.now() + CIRCUIT_OPEN_MS + 1);
    expect(providerCircuitState("tmdb")).toBe("half-open");

    hang();
    await timeoutOnce("https://api.themoviedb.org/3/d/probe", false);
    expect(providerCircuitState("tmdb")).toBe("half-open");

    // La siguiente petición es la nueva prueba y, si responde, cierra.
    vi.mocked(fetch).mockImplementation(async () => json({ id: 1 }));
    await expect(providerFetch("tmdb", "https://api.themoviedb.org/3/d/ok", { cache: false })).resolves.toEqual({ id: 1 });
    expect(providerCircuitState("tmdb")).toBe("closed");
  });

  it("las peticiones del calendario piden la opción: cinco series lentas no cierran TMDB", async () => {
    hang();
    for (let i = 0; i < CIRCUIT_FAILURE_THRESHOLD; i++) {
      const p = fetchTmdbTv(1000 + i, "es").catch((e) => e);
      await vi.advanceTimersByTimeAsync(CALENDAR_PROVIDER_TIMEOUT_MS);
      expect(((await p) as ProviderError).kind).toBe("timeout");
    }
    expect(providerCircuitState("tmdb")).toBe("closed");
  });
});
