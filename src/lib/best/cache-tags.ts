// KULTURA — Etiquetas y versión de caché de los rankings (F-06, COD-9).
// Módulo sin dependencias para que `POST /api/revalidate` no cargue el
// catálogo entero solo por conocer el nombre de la etiqueta.

/** Etiqueta de todas las cachés de /best. `POST /api/revalidate` la vacía. */
export const BEST_CACHE_TAG = "best-of";

/**
 * Súbela al cambiar la forma o el ORDEN de lo cacheado (v8: la selección
 * guarda su fecha y el suelo de votos aplicado, y cada título su
 * `externalId`, F-16; v7: media ponderada, DAT-4).
 */
export const BEST_CACHE_VERSION = "best-of-v8";

/** Etiqueta de las portadas de la landing (la aplica `lib/landing/showcase.ts`). */
export const SHOWCASE_CACHE_TAG = "showcase";

/** Etiqueta de las imágenes con profundidad de la landing (`lib/landing/media.ts`). La vacía la tarea semanal. */
export const LANDING_MEDIA_CACHE_TAG = "landing-media";

/**
 * Prefijo de las etiquetas de los mapas de profundidad de la sala de la ficha
 * (`lib/sala/depth.ts`, fase 8.5 3D-3a): una por imagen,
 * `media-depth:<16 hex de sha1(source_key)>`, para que la tarea de Actions
 * (3D-2) vacíe solo las fichas cuyos mapas escribe o borra, nunca todas.
 */
export const MEDIA_DEPTH_TAG_PREFIX = "media-depth:";
const MEDIA_DEPTH_TAG = /^media-depth:[0-9a-f]{16}$/;

/** ¿Es una etiqueta de mapas bien formada? */
export function isMediaDepthTag(tag: string): boolean {
  return MEDIA_DEPTH_TAG.test(tag);
}

/** Etiquetas que `POST /api/revalidate` acepta. */
export const REVALIDATABLE_TAGS: readonly string[] = [
  BEST_CACHE_TAG,
  SHOWCASE_CACHE_TAG,
  LANDING_MEDIA_CACHE_TAG,
];

/** ¿Acepta `POST /api/revalidate` esta etiqueta? Las fijas o una de mapas bien formada. */
export function isRevalidatableTag(tag: string): boolean {
  return REVALIDATABLE_TAGS.includes(tag) || isMediaDepthTag(tag);
}
