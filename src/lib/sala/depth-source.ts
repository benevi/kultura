// ============================================================
// KULTURA — La imagen de la sala de una obra, para calcular sus mapas (fase
// 8.5, 3D-2a)
//
// Los mapas solo valen para la imagen exacta que pinta la ficha, así que aquí
// no se elige nada: se siguen los mismos pasos que la ficha (`ficha-page.tsx`),
// con las mismas funciones y las mismas cachés. Si esto y la ficha no
// coincidieran, la clave no casaría y la ficha saldría en 2D.
//
// Se resuelve en español: la apaisada sin rótulo no depende del idioma y la
// que trae la ficha de TMDB casi nunca. Donde cambie, /en sale en 2D.
// ============================================================

import { loadMediaDetailResult } from "@/lib/media/detail-data";
import { parseMediaId } from "@/lib/media/media-id";
import { loadSalaFichaExtras } from "@/lib/media/sala-extras";
import { salaFichaWideImage, salaItemOf } from "@/lib/media/sala-item";
import { depthSourceKey } from "./depth-key";

const LOCALE = "es";

/**
 * - `ok`: hay imagen y su proveedor lleva mapas (TMDB o RAWG).
 * - `no-image`: la obra no tiene apaisada, o la de TMDB no llegó a tiempo. No
 *   es definitivo: la tarea no debe apuntarlo, solo volver a probar otro día.
 * - `unsupported`: su imagen es de un proveedor sin mapas.
 * - `missing`: el id no vale o el proveedor dice que la obra no existe.
 * - `unavailable`: no se sabe (proveedor caído o sin cupo).
 */
export type DepthSource =
  | { id: string; status: "ok"; key: string; src: string }
  | { id: string; status: "no-image" | "unsupported" | "missing" | "unavailable" };

/** La imagen de la sala de `media.id` (`movie_603`). Nunca lanza. */
export async function loadDepthSource(id: string): Promise<DepthSource> {
  const parsed = parseMediaId(id);
  if (!parsed) return { id, status: "missing" };
  try {
    const result = await loadMediaDetailResult(parsed.type, parsed.externalId, LOCALE);
    if (result.status !== "ok") return { id, status: result.status };
    const { item, trailerKey, providers } = result.data;
    const extras = await loadSalaFichaExtras(item, {
      locale: LOCALE,
      hasTrailer: Boolean(trailerKey),
      hasProviders: providers.length > 0,
    });
    const src = salaFichaWideImage(salaItemOf(item, extras));
    if (!src) return { id, status: "no-image" };
    const key = depthSourceKey(src);
    return key ? { id, status: "ok", key, src } : { id, status: "unsupported" };
  } catch {
    return { id, status: "unavailable" };
  }
}
