// ============================================================
// KULTURA — Capa de opciones de filtros (E59 · F5d)
// Para cada trigger visible de TYPE_FILTERS, produce sus opciones
// seleccionables {value,label}. value = slug canónico (key del Record del
// mapa de API correspondiente); NO se duplican values — se importan de los
// mapas existentes. label = placeholder humanizado (i18n real en F6).
//
// NO inyecta la opción "all": eso lo hace FilterBar para kind single/min.
// ============================================================

import { DEFAULT_DISCOVER_SORT, type DiscoverType } from "@/lib/discover/type-filters";
import {
  TMDB_GENRE_MOVIE,
  TMDB_GENRE_TV,
  TMDB_PROVIDER,
  TMDB_TV_STATUS,
  TMDB_SORT_MOVIE,
  TMDB_SORT_TV,
  TMDB_DURACION,
  TEMPORADAS_BUCKETS,
} from "@/lib/api/tmdb-maps";
import {
  JIKAN_GENRE,
  JIKAN_DEMOGRAPHIC,
  JIKAN_SORT,
  ANIME_STATUS,
  MANGA_STATUS,
  VOLUMENES_MIN,
} from "@/lib/api/jikan-maps";
import {
  RAWG_GENRE,
  RAWG_PLATFORM,
  RAWG_ORDERING,
  RAWG_MODOJUEGO_TAGS,
  DURACIONMEDIA_BUCKETS,
} from "@/lib/api/rawg-maps";
import { BOOKS_FORMATO, BOOKS_PUBLISHER } from "@/lib/api/books-maps";
// E-BOOKS-HIBRIDO: los géneros que se ofrecen en libros salen del mapa del
// proveedor que sirve el CATÁLOGO (Open Library). Ofrecer un género que el
// proveedor no entiende es ofrecer un filtro que no filtra.
import {
  OPEN_LIBRARY_GENRE,
  OPEN_LIBRARY_SORT,
} from "@/lib/api/openlibrary-maps";
import { COMIC_PUBLISHER } from "@/lib/api/comicvine-maps";
import { VALORACION_SLUGS } from "@/lib/api/valoracion";

export interface FilterOption {
  value: string;
  label: string;
}

/**
 * Placeholder legible a partir de un slug canónico. "title_az" → "Title Az",
 * "ciencia-ficcion" → "Ciencia Ficcion", "20plus" → "20plus".
 * i18n: F6 sustituye esto por traducciones reales por (type,key).
 */
export function humanizeSlug(slug: string): string {
  return slug
    .split(/[-_]/)
    .map((w) => (w ? w[0].toUpperCase() + w.slice(1) : w))
    .join(" ");
}

/**
 * Nombre oficial de cada plataforma. Son marcas: no se traducen, así que un
 * único mapa (en vez de una clave i18n por idioma) basta. Los nombres de los
 * proveedores de cine/series coinciden con los de Ajustes → Plataformas
 * (`src/lib/platforms/platforms.ts`: «Max», «Movistar Plus+»…). El slug (value)
 * no cambia: solo la etiqueta que se ve. Lo que no esté aquí cae a humanizeSlug.
 */
export const PLATFORM_LABELS: Record<string, string> = {
  // Proveedores de cine/series (TMDB_PROVIDER)
  netflix: "Netflix",
  "prime-video": "Prime Video",
  "disney-plus": "Disney+",
  "hbo-max": "Max",
  "apple-tv": "Apple TV+",
  "movistar-plus": "Movistar Plus+",
  filmin: "Filmin",
  skyshowtime: "SkyShowtime",
  crunchyroll: "Crunchyroll",
  // Plataformas de videojuegos (RAWG_PLATFORM)
  pc: "PC",
  ps5: "PS5",
  ps4: "PS4",
  "xbox-series": "Xbox Series X|S",
  "xbox-one": "Xbox One",
  switch: "Nintendo Switch",
  ios: "iOS",
  android: "Android",
  mac: "macOS",
  linux: "Linux",
};

/** Convierte las keys de un Record en opciones {value,label}. */
function optionsFromKeys(record: Record<string, unknown>): FilterOption[] {
  return Object.keys(record).map((value) => ({
    value,
    label: humanizeSlug(value),
  }));
}

// Catálogo de género por tipo (cada API tiene el suyo).
// "all" (agregado, R5): usa el catálogo de movie como proxy hasta el merge real.
const GENRE_BY_TYPE: Partial<Record<DiscoverType, Record<string, unknown>>> = {
  all: TMDB_GENRE_MOVIE,
  movie: TMDB_GENRE_MOVIE,
  tv: TMDB_GENRE_TV,
  anime: JIKAN_GENRE,
  manga: JIKAN_GENRE,
  book: OPEN_LIBRARY_GENRE,
  game: RAWG_GENRE,
  // comic: sin género (ComicVine no tiene género en issues) → no listado.
};

// Catálogo de sort por tipo (claves canónicas de cada SORT table).
// "all": claves canónicas base (popularity/rating/recent/title_az) vía TMDB_SORT_MOVIE.
const SORT_BY_TYPE: Record<DiscoverType, Record<string, unknown>> = {
  all: TMDB_SORT_MOVIE,
  movie: TMDB_SORT_MOVIE,
  tv: TMDB_SORT_TV,
  anime: JIKAN_SORT,
  manga: JIKAN_SORT,
  // E-BOOKS-SORT: Open Library no ordena por título, así que "Título A–Z" y
  // "Título Z–A" eran controles que no hacían nada — se cambiaban y salían los
  // mismos libros. El catálogo de libros ofrece solo lo que el proveedor sabe
  // honrar (misma política que el resto de triggers: nunca uno que mienta).
  book: OPEN_LIBRARY_SORT,
  comic: TMDB_SORT_MOVIE, // idem comic.
  game: RAWG_ORDERING,
};

// Catálogo de status por tipo/subtipo.
const STATUS_BY_TYPE: Partial<Record<DiscoverType, Record<string, unknown>>> = {
  anime: ANIME_STATUS,
  manga: MANGA_STATUS,
  tv: TMDB_TV_STATUS,
};

/**
 * Opciones seleccionables para un trigger (type,key). Devuelve [] si el trigger
 * no aplica a ese tipo (no debería ocurrir si key viene de TYPE_FILTERS[type]).
 */
export function getFilterOptions(
  type: DiscoverType,
  key: string
): FilterOption[] {
  switch (key) {
    case "genre": {
      const record = GENRE_BY_TYPE[type];
      return record ? optionsFromKeys(record) : [];
    }
    case "platform": {
      // platform = TMDB providers para movie/tv, RAWG platforms para game.
      const record = type === "game" ? RAWG_PLATFORM : TMDB_PROVIDER;
      return optionsFromKeys(record).map((o) => ({
        value: o.value,
        label: PLATFORM_LABELS[o.value] ?? o.label,
      }));
    }
    case "sort":
      // El de por defecto, el primero; el resto, en el orden de la tabla.
      return optionsFromKeys(SORT_BY_TYPE[type]).sort(
        (a, b) => Number(b.value === DEFAULT_DISCOVER_SORT) - Number(a.value === DEFAULT_DISCOVER_SORT)
      );
    case "status": {
      const record = STATUS_BY_TYPE[type];
      return record ? optionsFromKeys(record) : [];
    }
    case "demografia":
      return optionsFromKeys(JIKAN_DEMOGRAPHIC);
    case "duracion":
      return optionsFromKeys(TMDB_DURACION);
    case "formato":
      return optionsFromKeys(BOOKS_FORMATO);
    case "volumenes":
      return optionsFromKeys(VOLUMENES_MIN);
    case "editorial":
      // editorial aplica a book y comic con catálogos distintos (BUG R4a:
      // antes devolvía COMIC_PUBLISHER para ambos). book→editoriales de libro.
      return optionsFromKeys(
        type === "book" ? BOOKS_PUBLISHER : COMIC_PUBLISHER
      );
    // E59 R1 — keys nuevas del rediseño V2. Values estables; label vía
    // humanizeSlug (placeholder). // i18n: R6 sustituye por traducción real.
    case "valoracion":
      // Catálogo único compartido con los builders nativos (R4b).
      return VALORACION_SLUGS.map((value) => ({
        value,
        label: humanizeSlug(value),
      }));
    case "temporadas":
      // Catálogo único compartido con el post-filtro temporadas×tv (R4c-2).
      return Object.keys(TEMPORADAS_BUCKETS).map((value) => ({
        value,
        label: humanizeSlug(value),
      }));
    case "modojuego":
      // Catálogo único compartido con el post-filtro game (R4c-1).
      return Object.keys(RAWG_MODOJUEGO_TAGS).map((value) => ({
        value,
        label: humanizeSlug(value),
      }));
    case "duracionmedia":
      // Catálogo único compartido con el post-filtro game (R4c-1).
      return Object.keys(DURACIONMEDIA_BUCKETS).map((value) => ({
        value,
        label: humanizeSlug(value),
      }));
    case "estado":
      // estado(game) post-filter: tags Early Access / Lanzado. No toca
      // "status" tv/anime/manga (key distinta arriba).
      return type === "game"
        ? ["early-access", "released"].map((value) => ({
            value,
            label: humanizeSlug(value),
          }))
        : [];
    default:
      return [];
  }
}
