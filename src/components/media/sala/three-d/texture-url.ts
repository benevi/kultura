// ============================================================
// KULTURA — De dónde saca el motor 3D de la ficha la imagen para la GPU
// (fase 8.5, 3D-3a).
//
// Lo normal es la MISMA imagen que ya enseña la sala 2D: `SalaFichaImage` la
// pide con CORS en TMDB y RAWG, así que ya se puede subir como textura y no
// hay ni una descarga ni una transformación más. Solo si la 2D se tuvo que
// pedir sin CORS (el CDN falló con él) hace falta otra URL:
//   - TMDB: directa, a 1280 px (su CDN manda `Access-Control-Allow-Origin: *`).
//   - RAWG: por el optimizador de Next (mismo origen, sin CORS), a 1080 px y
//     con la calidad única (decisión del 09-12-2026). Una transformación por
//     juego, y solo en este caso.
// ============================================================

import { OPTIMIZER_QUALITY } from "@/lib/images/poster-url";
import { depthKeyProvider, depthSourceKey } from "@/lib/sala/depth-key";

/** Ancho del optimizador para la textura de RAWG (uno de `OPTIMIZER_WIDTHS`). */
export const RAWG_TEXTURE_WIDTH = 1080;

/** La URL para la textura cuando la imagen 2D no vale, o `null` si no hay ninguna (sin 3D). */
export function textureFallbackUrl(src: string): string | null {
  const key = depthSourceKey(src);
  if (!key) return null;
  const path = key.slice(key.indexOf("/") + 1);
  if (depthKeyProvider(key) === "tmdb") return `https://image.tmdb.org/t/p/w1280/${path}`;
  const rawg = `https://media.rawg.io/media/resize/1280/-/${path}`;
  return `/_next/image?url=${encodeURIComponent(rawg)}&w=${RAWG_TEXTURE_WIDTH}&q=${OPTIMIZER_QUALITY}`;
}

/** ¿Se puede subir esta `<img>` como textura sin pedir nada más? (cargada y pedida con CORS) */
export function imageIsTextureSafe(img: HTMLImageElement): boolean {
  return img.complete && img.naturalWidth > 0 && img.crossOrigin === "anonymous";
}
