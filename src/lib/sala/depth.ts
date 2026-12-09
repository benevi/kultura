// ============================================================
// KULTURA — Lectura de los mapas de la sala de la ficha (fase 8.5, 3D-3a)
//
// Una consulta por `source_key` (la clave primaria) a `media_depth`, dentro
// de la caché de datos (1 día, etiqueta `media-depth`, que la tarea de
// Actions vacía al escribir o borrar). Solo se llama con `SALA_FICHA_3D`
// encendida y con una imagen de TMDB o RAWG.
//
// Nunca lanza. Sin tabla (la migración de 3D-1 aún no está aplicada), sin
// fila o con cualquier fallo devuelve `null` y la ficha sale en 2D, igual que
// `getLandingMedia()`. Tras un fallo no vuelve a preguntar en 5 minutos: con
// la tabla ausente, la ficha no gasta una consulta por visita.
// ============================================================

import "server-only";
import { unstable_cache } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { MEDIA_DEPTH_CACHE_TAG } from "@/lib/best/cache-tags";
import { createLogger } from "@/lib/logger";
import { depthKeyProvider } from "./depth-key";
import { toSalaDepth, type SalaDepth, type SalaDepthRow } from "./depth-map";

const log = createLogger("media-depth");
const DAY_SECONDS = 60 * 60 * 24;
/** Tras un fallo de la base (tabla ausente incluida), cuánto se deja sin preguntar. */
export const SALA_DEPTH_BACKOFF_MS = 5 * 60 * 1000;

const COLUMNS = "source_key, status, mask_path, depth_path, width, height, computed_at";

/**
 * `media_depth` aún no está en `src/types/supabase.ts` (llega con 3D-1): la
 * consulta va sin tipos de la base, con la forma justa que se usa.
 */
interface DepthQuery extends PromiseLike<{ data: SalaDepthRow | null; error: { message: string } | null }> {
  select(columns: string): DepthQuery;
  eq(column: string, value: string): DepthQuery;
  maybeSingle(): DepthQuery;
}
type UntypedClient = { from(table: string): DepthQuery };

const cached = unstable_cache(
  async (sourceKey: string): Promise<SalaDepthRow | null> => {
    const db = createAdminClient() as unknown as UntypedClient;
    const { data, error } = await db
      .from("media_depth")
      .select(COLUMNS)
      .eq("source_key", sourceKey)
      .eq("status", "ready")
      .maybeSingle();
    if (error) throw new Error(error.message);
    return data ?? null;
  },
  ["media-depth-v1"],
  { revalidate: DAY_SECONDS, tags: [MEDIA_DEPTH_CACHE_TAG] },
);

let failedUntil = 0;

/** Solo para los tests: olvida el último fallo. */
export function resetSalaDepthBackoff(): void {
  failedUntil = 0;
}

/** Los mapas listos de una imagen (`depthSourceKey`), o `null`. Nunca lanza. */
export async function getSalaDepth(sourceKey: string | null | undefined): Promise<SalaDepth | null> {
  if (!sourceKey || !depthKeyProvider(sourceKey)) return null;
  if (Date.now() < failedUntil) return null;
  try {
    const depth = toSalaDepth(await cached(sourceKey));
    return depth && depth.sourceKey === sourceKey ? depth : null;
  } catch (e) {
    failedUntil = Date.now() + SALA_DEPTH_BACKOFF_MS;
    log.warn(`sin mapas de la sala · ${e instanceof Error ? e.message : String(e)}`);
    return null;
  }
}
