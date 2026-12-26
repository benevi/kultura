// ============================================================
// KULTURA — TYPE_FILTERS central (E59 · R2 V2)
// Fuente de verdad ÚNICA de:
//   - el orden canónico de tipos incl. "all" (TYPE_ORDER) → barra TIPO + validación
//   - qué triggers de filtro se MUESTRAN por tipo (TYPE_FILTERS)
//
// Contrato: el mockup es la fuente de verdad.
// Política A: pares sin dato en la API se OCULTAN (no aparecen aquí).
// "nunca un trigger que mienta": solo se listan triggers `nativo` o `post` viable.
//
// `paramKey` = el query param que /api/discover parsea. Los paramKeys nuevos
// (rating/seasons/gamemode/playtime) los IGNORA el backend hasta R4 (inocuo).
// ============================================================

import type { MediaType } from "@/types/media";

/** MediaType extendido con el agregado "all" (modo Descubrir todos). */
export type DiscoverType = MediaType | "all";

/**
 * Orden canónico de la barra TIPO (spec V2 §Barra). Incluye "all" primero.
 *   all → movie → tv → anime → book → manga → game → comic
 * Fuente de verdad de orden para la barra TIPO y para validar `type`.
 */
export const TYPE_ORDER: readonly DiscoverType[] = [
  "all",
  "movie",
  "tv",
  "anime",
  "book",
  "manga",
  "game",
  "comic",
] as const;

/**
 * Naturaleza de un trigger de cara a la UI (FilterBar v3, todo-popover):
 *  - 'single'     : una opción exclusiva (year, valoracion, sort, duracion…).
 *  - 'multi'      : lista de opciones combinables (platform, idioma, demografia).
 *  - 'searchable' : multi con buscador (genre, editorial).
 */
export type FilterKind = "single" | "multi" | "searchable";

/** Un trigger visible: su clave UI, su naturaleza y el query param real. */
export interface FilterTrigger {
  /** Clave lógica del filtro (también clave i18n en `filters`). */
  key: string;
  kind: FilterKind;
  /** Query param que /api/discover parsea (ver discover-params.ts). */
  paramKey: string;
  /**
   * true = no es filtro nativo de la API; se aplica como post-filtro en el
   * Route Handler (overfetch + re-paginar, spec §Soporte backend). Visible pero
   * degrada paginación a estimada.
   */
  postFilter?: boolean;
  /** 'end' = se empuja a la derecha de la fila FILTROS (ml-auto). Solo sort. */
  align?: "end";
}

/**
 * Orden de Descubrir cuando la URL no trae ninguno: lo más reciente primero
 * (Víctor, 26-12-2026). Lo pide el cliente a la API de forma explícita
 * (`useDiscoverUrl`) y es la primera opción del desplegable, la que se enseña
 * sin nada elegido.
 */
export const DEFAULT_DISCOVER_SORT = "release_desc";

// Triggers reutilizables (misma definición en varios tipos).
const GENRE: FilterTrigger = { key: "genre", kind: "searchable", paramKey: "genre" };
const YEAR: FilterTrigger = { key: "year", kind: "single", paramKey: "year" };
const VALORACION: FilterTrigger = { key: "valoracion", kind: "single", paramKey: "rating" };
const PLATFORM: FilterTrigger = { key: "platform", kind: "multi", paramKey: "platform" };
const STATUS: FilterTrigger = { key: "status", kind: "multi", paramKey: "status" };
const DEMOGRAFIA: FilterTrigger = { key: "demografia", kind: "multi", paramKey: "demografia" };
const DURACION: FilterTrigger = { key: "duracion", kind: "single", paramKey: "duracion" };
const FORMATO: FilterTrigger = { key: "formato", kind: "multi", paramKey: "formato" };
const SORT: FilterTrigger = { key: "sort", kind: "single", paramKey: "sort", align: "end" };

// post-filters (no nativos): visibles pero degradan paginación a estimada.
const TEMPORADAS: FilterTrigger = { key: "temporadas", kind: "single", paramKey: "seasons", postFilter: true };
const VOLUMENES: FilterTrigger = { key: "volumenes", kind: "single", paramKey: "volumenes", postFilter: true };
const EDITORIAL: FilterTrigger = { key: "editorial", kind: "searchable", paramKey: "editorial", postFilter: true };
const MODOJUEGO: FilterTrigger = { key: "modojuego", kind: "multi", paramKey: "gamemode", postFilter: true };
const DURACIONMEDIA: FilterTrigger = { key: "duracionmedia", kind: "single", paramKey: "playtime", postFilter: true };
// valoracion(game) y estado(game) son post-filter (metacritic / tag Early Access).
const VALORACION_GAME: FilterTrigger = { key: "valoracion", kind: "single", paramKey: "rating", postFilter: true };
const ESTADO_GAME: FilterTrigger = { key: "estado", kind: "multi", paramKey: "estado", postFilter: true };

/**
 * Triggers VISIBLES por tipo. Orden = orden de render (spec V2 §Matriz).
 * `sort` (align:'end') va en TODOS los tipos, empujado a la derecha.
 * Los 7 ocultos (política A) NO aparecen: valoracion×book, valoracion×comic,
 * estado×book, estado×comic, temporadas×anime, demografia×anime y
 * valoracion×manga (estos dos últimos desde E-ANIME-SOURCE/E-MANGA-SOURCE,
 * ver comentarios en `anime`/`manga` más abajo).
 */
export const TYPE_FILTERS: Record<DiscoverType, FilterTrigger[]> = {
  // all: genero, anio, valoracion, plataforma.
  all: [GENRE, YEAR, VALORACION, PLATFORM, SORT],
  // movie: genero, anio, valoracion, duracion, plataforma.
  // Trigger `idioma` retirado: el catálogo ya sigue el locale activo de la app
  // (E-TMDB-LOCALE) y el override manual usaba códigos TMDB (es-ES/en-US) que
  // no son válidos para el resto de proveedores (Google Books/Jikan) — fuente
  // de resultados vacíos. Ver también books-maps.ts.
  movie: [GENRE, YEAR, VALORACION, DURACION, PLATFORM, SORT],
  // tv: genero, anio, valoracion, estado, temporadas, plataforma.
  tv: [GENRE, YEAR, VALORACION, STATUS, TEMPORADAS, PLATFORM, SORT],
  // anime: genero, anio, valoracion, estado.
  // `demografia` retirado (2026-09-13, E-ANIME-SOURCE): AniList (que
  // reemplaza a Jikan) no tiene equivalente fiable para shonen/shojo/seinen/
  // josei — su taxonomía de tags no distingue demografía (a diferencia de
  // MangaDex, que sí expone `publicationDemographic` como campo real para
  // manga). Política "nunca un trigger que mienta" → se oculta en vez de
  // dejar un filtro que nunca filtra nada. manga conserva demografia (sigue
  // siendo MangaDex).
  anime: [GENRE, YEAR, VALORACION, STATUS, SORT],
  // manga: genero, anio, demografia, estado, volumenes.
  // `valoracion` retirado (2026-09-13, E-MANGA-SOURCE): MangaDex no expone
  // rating en el propio `/manga` (vive en un endpoint de estadísticas aparte,
  // `/statistics/manga`, no filtrable) — a diferencia de Jikan, que sí tenía
  // `min_score` nativo para manga. Se oculta en vez de dejar un filtro que ya
  // no filtra nada (mismo criterio que `demografia` en anime, arriba).
  manga: [GENRE, YEAR, DEMOGRAFIA, STATUS, VOLUMENES, SORT],
  // book: genero, anio, formato. `editorial` retirado a petición del usuario
  // (2026-09-12) — se mantiene en `comic`, donde sí es un post-filtro fiable.
  book: [GENRE, YEAR, FORMATO, SORT],
  // game: plataforma, genero, modojuego, anio, valoracion, duracionmedia, estado.
  game: [PLATFORM, GENRE, MODOJUEGO, YEAR, VALORACION_GAME, DURACIONMEDIA, ESTADO_GAME, SORT],
  // comic: anio, editorial, volumenes.
  // NOTA R2: el mockup lista 'genero' en comic, pero ComicVine no expone género
  // en issues (sin catálogo en comicvine-maps). Política "nunca trigger que
  // mienta" → se OMITE genre en comic (única divergencia del mockup). Ver spec V2.
  comic: [YEAR, EDITORIAL, VOLUMENES, SORT],
};

/**
 * Puente key→paramKey (E88). La UI opera con `key` (clave lógica / i18n); la URL
 * y el parser del backend (discover-params.ts) operan con `paramKey`. Este es el
 * ÚNICO punto de traducción: el cliente debe escribir/leer la URL por `paramKey`,
 * no por `key`, o el filtro se pierde en el flujo real (bug E88: `valoracion` vs
 * `rating`, y análogos `temporadas`/`seasons`, `modojuego`/`gamemode`,
 * `duracionmedia`/`playtime`).
 *
 * Se deriva de TYPE_FILTERS (fuente de verdad única) recorriendo todos los
 * triggers de todos los tipos. Un `key` con paramKey distinto según tipo sería
 * incoherente; hoy cada `key` mapea a un único `paramKey` (VALORACION y
 * VALORACION_GAME comparten key `valoracion` y paramKey `rating`).
 */
export const PARAM_KEY_BY_KEY: Record<string, string> = Object.fromEntries(
  Object.values(TYPE_FILTERS)
    .flat()
    .map((trigger) => [trigger.key, trigger.paramKey])
);

/** paramKey de un `key` de filtro; si no hay mapeo, el propio key (identidad). */
export function paramKeyFor(key: string): string {
  return PARAM_KEY_BY_KEY[key] ?? key;
}
