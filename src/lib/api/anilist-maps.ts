// ============================================================
// KULTURA — AniList filter translation tables (E-ANIME-SOURCE)
// Traduce el contrato canónico de filtros de anime (mismos slugs que ya
// consumía Jikan — reutilizados por la UI existente, ver filter-options.ts)
// a los params nativos de la query GraphQL de AniList (anilist.ts).
//
// demografia (shonen/shoujo/seinen/josei/kids): SIN equivalente fiable en
// AniList — su taxonomía de tags no tiene una categoría "demografía" (a
// diferencia de MangaDex, que sí expone `publicationDemographic` como campo
// real). Política A del proyecto ("nunca un trigger que mienta"): el
// trigger `demografia` se retira de `TYPE_FILTERS.anime` en vez de dejar un
// filtro visible que nunca filtra nada — ver type-filters.ts.
// ============================================================

import { valoracionThreshold } from "@/lib/api/valoracion";
import { todayIso } from "@/lib/api/catalog-window";
import type { AniListDiscoverParams } from "@/lib/api/anilist";

export interface AniListFilters {
  genre?: string[];
  year?: string | null;
  status?: string | null;
  sort?: string | null;
  valoracion?: string | null;
}

// slug canónico (mismo set que JIKAN_GENRE, reusado por GENRE_BY_TYPE.anime
// en filter-options.ts) → nombre de género literal de AniList (su schema usa
// el nombre en inglés tal cual, no un id numérico — nada que verificar en
// vivo, a diferencia de los tag UUID de MangaDex).
export const ANILIST_GENRE: Record<string, string> = {
  accion: "Action",
  aventura: "Adventure",
  comedia: "Comedy",
  drama: "Drama",
  fantasia: "Fantasy",
  terror: "Horror",
  misterio: "Mystery",
  romance: "Romance",
  "ciencia-ficcion": "Sci-Fi",
  "recuentos-de-la-vida": "Slice of Life",
  deportes: "Sports",
  sobrenatural: "Supernatural",
  suspense: "Thriller", // AniList no distingue "Suspense" de "Thriller"
};

// ── Nombre de género de AniList → slug de etiqueta (F-06, DAT-2) ───────────────
// AniList solo nombra sus géneros en inglés (los 18 de su esquema; `Hentai` no
// llega porque las consultas piden `isAdult: false`). Claves normalizadas; el
// texto lo pone `discoverFilters.options.genre.<slug>` en cada idioma.
export const ANILIST_GENRE_LABEL: Record<string, string> = {
  action: "accion",
  adventure: "aventura",
  comedy: "comedia",
  drama: "drama",
  ecchi: "ecchi",
  fantasy: "fantasia",
  horror: "terror",
  "mahou shoujo": "mahou-shoujo",
  mecha: "mecha",
  music: "musica",
  mystery: "misterio",
  psychological: "psicologico",
  romance: "romance",
  "sci-fi": "ciencia-ficcion",
  "slice of life": "recuentos-de-la-vida",
  sports: "deportes",
  supernatural: "sobrenatural",
  thriller: "suspense",
};

// canónico (ANIME_STATUS de jikan-maps, reusado por STATUS_BY_TYPE.anime) →
// MediaStatus de AniList. Cobertura completa (a diferencia de MangaDex, los
// 3 valores canónicos de anime tienen equivalente exacto).
export const ANILIST_STATUS: Record<string, string> = {
  airing: "RELEASING",
  complete: "FINISHED",
  upcoming: "NOT_YET_RELEASED",
};

// canónico → MediaSort de AniList. order siempre presente (default popularity).
const ANILIST_SORT: Record<string, string> = {
  popularity: "POPULARITY_DESC",
  rating: "SCORE_DESC",
  release_desc: "START_DATE_DESC",
  release_asc: "START_DATE",
  title_az: "TITLE_ROMAJI",
  title_za: "TITLE_ROMAJI_DESC",
};

/**
 * «Más recientes» pide además (medido el 26-12-2026): con fecha de estreno
 * (`START_DATE_DESC` pone delante las obras SIN fecha), ya en emisión o
 * terminadas, y con un mínimo de gente que la sigue; si no, la primera página
 * eran cortos y vídeos sin seguidores.
 */
const RECENT_MIN_POPULARITY = 500;
/** FuzzyDateInt por debajo de cualquier fecha real: deja fuera las que no tienen. */
const ANY_START_DATE = 10000000;

function anilistSort(sort: string | null | undefined): string {
  return (sort && ANILIST_SORT[sort]) || ANILIST_SORT.popularity;
}

// ── Año / década → startDate_greater/lesser (FuzzyDateInt YYYYMMDD) ───────────
// Mismo contrato que jikanDateRange (jikan-maps.ts): decenio ("1990s"),
// "classic" (1900-1999) o año exacto → rango. AniList no tiene un operador de
// "año exacto" de rango (solo `seasonYear` como igualdad estricta, que exigiría
// un camino aparte para exact-year vs década) — un rango cubre los 3 casos con
// la misma fórmula, más simple de mantener y de testear.

export interface AniListDateRange {
  startDate_greater: number;
  startDate_lesser: number;
}

function rangeBounds(startYear: number, endYear: number): AniListDateRange {
  return {
    startDate_greater: (startYear - 1) * 10000 + 1231,
    startDate_lesser: (endYear + 1) * 10000 + 101,
  };
}

/**
 * Cota superior EXCLUSIVA en FuzzyDateInt para "no más tarde que hoy".
 * `startDate_lesser` es estrictamente menor-que (por eso los rangos usan
 * `(endYear + 1) * 10000 + 101`), así que hoy se expresa como el entero de hoy
 * + 1. Puede dar un día inexistente (20260931) y da igual: AniList compara
 * FuzzyDateInt como NÚMERO, y ese valor queda entre el 30 de septiembre y el 1
 * de octubre, que es exactamente la frontera buscada.
 */
export function aniListTodayBound(today: Date = new Date()): number {
  return parseInt(todayIso(today).replace(/-/g, ""), 10) + 1;
}

export function aniListDateRange(
  year: string | null | undefined
): AniListDateRange | null {
  if (!year) return null;

  const decade = /^(\d{4})s$/.exec(year);
  if (decade) {
    const start = parseInt(decade[1], 10);
    return rangeBounds(start, start + 9);
  }

  if (year === "classic") return rangeBounds(1900, 1999);

  if (/^\d{4}$/.test(year)) {
    const y = parseInt(year, 10);
    return rangeBounds(y, y);
  }

  return null;
}

/**
 * Construye los params nativos de la query de descubrir/buscar de AniList.
 * `sort` siempre presente (default popularity). Vacío/desconocido se omite
 * sin romper la query (nunca lanza).
 */
export function buildAniListDiscoverParams(
  filters: AniListFilters = {}
): AniListDiscoverParams {
  const genre_in = (filters.genre ?? [])
    .map((slug) => ANILIST_GENRE[slug])
    .filter((g): g is string => Boolean(g));

  const status = filters.status ? ANILIST_STATUS[filters.status] : undefined;

  const range = aniListDateRange(filters.year);

  // E-CATALOGO-FUTURO: el catálogo no muestra anime que aún no ha empezado a
  // emitirse. Sin tope, `START_DATE_DESC` ("Más recientes") abre justo por lo
  // que no existe todavía.
  //
  // EXCEPCIÓN: `estado=upcoming` (NOT_YET_RELEASED) pide precisamente eso, así
  // que ahí no se acota — con tope, ese filtro devolvería siempre cero.
  //
  // Rango que EMPIEZA en el futuro: se respeta (recortarlo daría una ventana
  // invertida = catálogo vacío).
  const todayBound = aniListTodayBound();
  const wantsUpcoming = filters.status === "upcoming";
  const startsInFuture = Boolean(
    range && range.startDate_greater >= todayBound
  );
  const startDate_lesser = wantsUpcoming || startsInFuture
    ? range?.startDate_lesser
    : Math.min(range?.startDate_lesser ?? todayBound, todayBound);

  // Valoracion (nativo, 0-10 canónico → 0-100 de AniList): AniList solo
  // ofrece "_greater" (estrictamente mayor que), no un "_greater_or_equal" →
  // se resta 1 al umbral*10 para aproximar "≥ umbral" con "> umbral*10 - 1".
  const minScore = valoracionThreshold(filters.valoracion);

  // De lo que no se ha estrenado no hay «más recientes»: por popularidad.
  const recent = filters.sort === "release_desc" && !wantsUpcoming;
  const sort = filters.sort === "release_desc" && wantsUpcoming ? "popularity" : filters.sort;

  return {
    genre_in: genre_in.length > 0 ? genre_in : undefined,
    status,
    startDate_greater: range?.startDate_greater ?? (recent ? ANY_START_DATE : undefined),
    startDate_lesser,
    ...(recent ? { popularity_greater: RECENT_MIN_POPULARITY } : {}),
    ...(recent && !status ? { status_in: ["RELEASING", "FINISHED"] } : {}),
    sort: [anilistSort(sort)],
    averageScore_greater: minScore !== null ? minScore * 10 - 1 : undefined,
  };
}
