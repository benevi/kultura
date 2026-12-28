// ============================================================
// KULTURA — Banderas de «Sala» (fase 8.5, docs/fase8/8-5-pantallas.md)
// ------------------------------------------------------------
// Una bandera por pantalla, leída en el servidor como `QUICK_ADD`:
//   - `0` o sin definir: la pantalla de hoy, sin cambios;
//   - `1`: «Sala» para todos;
//   - `prueba`: «Sala» solo para quien trae la cookie de prueba, que se pone
//     y se quita con el enlace `/api/sala-prueba?on=1|0` (para los usuarios
//     de P-Uso). La cookie no lleva datos personales: solo `1`.
// ============================================================

/** Cookie de prueba de «Sala»: la misma para todas las pantallas con bandera. */
export const SALA_TEST_COOKIE = "kultura_sala_prueba";
/** Lo que vale la cookie cuando está puesta. */
export const SALA_TEST_COOKIE_VALUE = "1";
/** Caducidad de la cookie: lo que dura una bandera (docs/banderas.json, 60 días). */
export const SALA_TEST_COOKIE_MAX_AGE = 60 * 24 * 60 * 60;

export type SalaFlagMode = "off" | "on" | "test";

/** Modo de una bandera de «Sala» a partir del valor de su variable de entorno. */
export function salaFlagMode(raw: string | undefined): SalaFlagMode {
  const value = raw?.trim().toLowerCase();
  if (value === "1") return "on";
  if (value === "prueba") return "test";
  return "off";
}

/** ¿Trae la petición la cookie de prueba? */
export function hasSalaTestCookie(value: string | undefined): boolean {
  return value === SALA_TEST_COOKIE_VALUE;
}

/** ¿Se ve «Sala» con este modo y esta cookie? */
export function salaEnabled(mode: SalaFlagMode, cookieValue: string | undefined): boolean {
  if (mode === "on") return true;
  if (mode === "test") return hasSalaTestCookie(cookieValue);
  return false;
}

/** La cookie de prueba que pone (`on`) o quita el enlace `/api/sala-prueba`. */
export function salaTestCookie(on: boolean, secure: boolean) {
  return {
    name: SALA_TEST_COOKIE,
    value: on ? SALA_TEST_COOKIE_VALUE : "",
    options: {
      httpOnly: true,
      sameSite: "lax" as const,
      secure,
      path: "/",
      maxAge: on ? SALA_TEST_COOKIE_MAX_AGE : 0,
    },
  };
}

/**
 * A dónde vuelve el enlace de prueba: una ruta de este sitio
 * (`/es/media/movie/496243`), nunca otra web (`//x.com`, `/\x.com`,
 * `/<tab>/x.com`: el analizador de URL quita tabuladores y saltos de línea,
 * así que también se rechaza cualquier carácter de control).
 */
// eslint-disable-next-line no-control-regex -- justo lo que se busca rechazar
const UNSAFE_NEXT = /[\u0000-\u001F\u007F\\]/;

export function salaTestNext(raw: string | null): string {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//") || UNSAFE_NEXT.test(raw)) return "/";
  return raw;
}

/** Una bandera de «Sala» en el servidor. Solo lee la cookie con la bandera en `prueba`. */
async function salaFlagEnabled(raw: string | undefined): Promise<boolean> {
  const mode = salaFlagMode(raw);
  if (mode === "on") return true;
  if (mode !== "test") return false;
  const { cookies } = await import("next/headers");
  const store = await cookies();
  return salaEnabled(mode, store.get(SALA_TEST_COOKIE)?.value);
}

/**
 * Ficha en «Sala» (`SALA_FICHA`). Solo lee la cookie con la bandera en
 * `prueba`: con `0` la ficha sale como hoy.
 */
export function salaFichaEnabled(): Promise<boolean> {
  return salaFlagEnabled(process.env.SALA_FICHA);
}

/**
 * Capa 3D de la sala de la ficha (`SALA_FICHA_3D`, fase 8.5 3D-3a). Solo tiene
 * efecto con `SALA_FICHA` encendida. La misma cookie y la misma lógica que las
 * otras: con `0` la ficha no lee `media_depth` ni descarga el motor.
 */
export function salaFicha3dEnabled(): Promise<boolean> {
  return salaFlagEnabled(process.env.SALA_FICHA_3D);
}

/**
 * `SALA_FICHA_3D` para la ficha cacheable de quien no tiene sesión
 * (`media-anonima`, `FICHA_ISR`): solo con `1`, sin leer cookies, como
 * `SALA_FICHA` en esa misma página.
 */
export function salaFicha3dForAll(): boolean {
  return salaFlagMode(process.env.SALA_FICHA_3D) === "on";
}

/**
 * Biblioteca en «Sala» (`SALA_BIBLIOTECA`, fase 8.5 B1). La misma cookie y la
 * misma lógica que `SALA_FICHA`: con `0` la biblioteca sale como hoy.
 */
export function salaBibliotecaEnabled(): Promise<boolean> {
  return salaFlagEnabled(process.env.SALA_BIBLIOTECA);
}

/**
 * Descubrir en «Sala» (`SALA_DESCUBRIR`, fase 8.5 D1): la barra de búsqueda y
 * la rejilla. La misma cookie y la misma lógica que las otras: con `0`
 * Descubrir sale como hoy.
 */
export function salaDescubrirEnabled(): Promise<boolean> {
  return salaFlagEnabled(process.env.SALA_DESCUBRIR);
}

/**
 * Inicio en «Sala» (`SALA_INICIO`, fase 8.5 I1): el título, «Continúa donde
 * lo dejaste» y las filas de amigos y novedades. La misma cookie y la misma
 * lógica que las otras: con `0` Inicio sale como hoy.
 */
export function salaInicioEnabled(): Promise<boolean> {
  return salaFlagEnabled(process.env.SALA_INICIO);
}

/**
 * Perfil en «Sala» (`SALA_PERFIL`, fase 8.5 P1): `/profile/[username]` y, desde
 * P3, las páginas públicas `/u/[username]` y `/u/[username]/r/…`. La misma
 * cookie y la misma lógica que las otras: con `0` el perfil sale como hoy, y
 * con `0` o `1` no se lee ninguna cookie (las públicas pueden decidirlo con
 * `salaFlagMode(process.env.SALA_PERFIL) === "on"`, como `media-anonima`).
 */
export function salaPerfilEnabled(): Promise<boolean> {
  return salaFlagEnabled(process.env.SALA_PERFIL);
}

/**
 * Listas en «Sala» (`SALA_LISTAS`, fase 8.5 L1): el índice `/lists` y, en
 * L2–L5, el diálogo de crear, el detalle y la lista pública. La misma cookie y
 * la misma lógica que las otras: con `0` las listas salen como hoy.
 */
export function salaListasEnabled(): Promise<boolean> {
  return salaFlagEnabled(process.env.SALA_LISTAS);
}

/**
 * Ajustes en «Sala» (`SALA_AJUSTES`, fase 8.5 A1): `/settings` y, en A5,
 * `/settings/import`. La misma cookie y la misma lógica que las otras: con
 * `0` Ajustes sale como hoy. La página ya es dinámica (sesión), así que en
 * `prueba` leer la cookie no cambia nada.
 */
export function salaAjustesEnabled(): Promise<boolean> {
  return salaFlagEnabled(process.env.SALA_AJUSTES);
}

/**
 * Amigos en «Sala» (`SALA_AMIGOS`, fase 8.5 AM1): `/friends`. La misma cookie
 * y la misma lógica que las otras: con `0` Amigos sale como hoy. La página ya
 * es dinámica (sesión), así que en `prueba` leer la cookie no cambia nada.
 */
export function salaAmigosEnabled(): Promise<boolean> {
  return salaFlagEnabled(process.env.SALA_AMIGOS);
}

/**
 * Grupos en «Sala» (`SALA_GRUPOS`, fase 8.5 G1): `/groups` y, desde G3,
 * `/groups/[id]`. La misma cookie y la misma lógica que las otras: con `0`
 * Grupos sale como hoy. Las dos páginas ya son dinámicas (sesión), así que en
 * `prueba` leer la cookie no cambia nada.
 */
export function salaGruposEnabled(): Promise<boolean> {
  return salaFlagEnabled(process.env.SALA_GRUPOS);
}

/**
 * Mensajes en «Sala» (`SALA_CHAT`, fase 8.5 C1): `/chat` y, desde C3,
 * `/chat/[id]`. La misma cookie y la misma lógica que las otras: con `0`
 * Mensajes sale como hoy. Las dos páginas ya son dinámicas (sesión), así que
 * en `prueba` leer la cookie no cambia nada.
 */
export function salaChatEnabled(): Promise<boolean> {
  return salaFlagEnabled(process.env.SALA_CHAT);
}

/**
 * Calendario en «Sala» (`SALA_CALENDARIO`, fase 8.5 Cal1): `/calendar`. La
 * misma cookie y la misma lógica que las otras: con `0` el Calendario sale
 * como hoy. La página ya es dinámica (sesión), así que en `prueba` leer la
 * cookie no cambia nada.
 */
export function salaCalendarioEnabled(): Promise<boolean> {
  return salaFlagEnabled(process.env.SALA_CALENDARIO);
}

/**
 * Avisos en «Sala» (`SALA_AVISOS`, fase 8.5 Av1): `/notifications` y, desde
 * Av3, `/email/confirm` y `/email/unsubscribe` (sin sesión). La misma cookie
 * y la misma lógica que las otras: con `0` salen como hoy. Las tres páginas
 * ya son dinámicas (sesión o `searchParams`), así que en `prueba` leer la
 * cookie no cambia nada.
 */
export function salaAvisosEnabled(): Promise<boolean> {
  return salaFlagEnabled(process.env.SALA_AVISOS);
}

/**
 * Entrada en «Sala» (`SALA_ENTRADA`, fase 8.5 En1): `/login` en sus tres
 * modos (entrar, crear cuenta y recuperar), desde En2 `/reset-password` y desde
 * En3 `/welcome`.
 * La misma cookie y la misma lógica que las otras: con `0` la entrada sale
 * como hoy. Las tres páginas ya son dinámicas (`ƒ` en el build), así que en
 * `prueba` leer la cookie no cambia nada. La landing no la lee: seguirá estática (En5, solo con `1`).
 */
export function salaEntradaEnabled(): Promise<boolean> {
  return salaFlagEnabled(process.env.SALA_ENTRADA);
}

/**
 * Marca y armazón en «Sala» (`SALA_MARCA`, fase 8.5 M2): la cabecera con
 * sesión con el logo nuevo. Con sesión la página ya lee cookies, así que aquí
 * vale `prueba`. Con `0` la cabecera sale como hoy.
 */
export function salaMarcaEnabled(): Promise<boolean> {
  return salaFlagEnabled(process.env.SALA_MARCA);
}

/**
 * `SALA_MARCA` para lo que se pinta sin sesión (la cabecera pública y los
 * iconos de la página): solo con `1`, sin leer cookies, para no volver
 * dinámicas las páginas públicas estáticas (rankings, legales). Con `prueba`
 * las públicas siguen como hoy.
 */
export function salaMarcaForAll(): boolean {
  return salaFlagMode(process.env.SALA_MARCA) === "on";
}

/**
 * `SALA_MARCA` para las tarjetas al compartir: /u (lista, perfil y nota), sitio y rankings.
 * Las piden los servidores de WhatsApp, X…, que no traen la cookie de prueba:
 * con `prueba` también salen en «Sala», para todos (Víctor, 26-12-2026).
 */
export function salaTarjetasEnabled(): boolean {
  return salaFlagMode(process.env.SALA_MARCA) !== "off";
}

/**
 * `SALA_ENTRADA` para la portada (fase 8.5 En5, [Q3]): solo con `1`, sin leer
 * cookies, para que siga estática y en el CDN (un HTML por idioma). Con
 * `prueba` la portada sale como hoy; se revisa con capturas y un preview.
 */
export function salaEntradaForAll(): boolean {
  return salaFlagMode(process.env.SALA_ENTRADA) === "on";
}
