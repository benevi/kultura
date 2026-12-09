// ============================================================
// KULTURA — Lectura de los mapas de la sala de la ficha (fase 8.5, 3D-3a)
//
// Una consulta por `source_key` (la clave primaria) a `media_depth`, dentro
// de la caché de datos (1 día, una etiqueta POR IMAGEN, `mediaDepthTag`, que
// la tarea de Actions vacía al escribir o borrar esos mapas: revalidar una no
// tira la caché de las demás fichas). Solo se llama con `SALA_FICHA_3D`
// encendida y con una imagen de TMDB o RAWG.
//
// Nunca lanza. Sin tabla (la migración de 3D-1 aún no aplicada en esa base), sin
// fila o con cualquier fallo devuelve `null` y la ficha sale en 2D, igual que
// `getLandingMedia()`. Tras un fallo no vuelve a preguntar en 5 minutos: con
// la tabla ausente, la ficha no gasta una consulta por visita.
// ============================================================

import "server-only";
import { createHash } from "node:crypto";
import { unstable_cache } from "next/cache";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/types/supabase";
import { publicEnv } from "@/lib/env.public";
import { MEDIA_DEPTH_TAG_PREFIX } from "@/lib/best/cache-tags";
import { createLogger } from "@/lib/logger";
import { depthKeyProvider } from "./depth-key";
import { toSalaDepth, type SalaDepth, type SalaDepthRow } from "./depth-map";

const log = createLogger("media-depth");
const DAY_SECONDS = 60 * 60 * 24;
/** Tras un fallo de la base (tabla ausente incluida), cuánto se deja sin preguntar. */
export const SALA_DEPTH_BACKOFF_MS = 5 * 60 * 1000;

/** Plazo para Supabase: una base lenta deja la ficha en 2D, no la retrasa. */
const SUPABASE_TIMEOUT_MS = 2000;

/**
 * Cliente anónimo y sin cookies: la política de `media_depth` deja leer las
 * filas `ready` a `anon` (migración 20261231000012), así que no hace falta la
 * clave de servicio, y sin cookies la lectura cabe en la caché de datos.
 */
function anonClient() {
  return createClient<Database>(publicEnv.NEXT_PUBLIC_SUPABASE_URL, publicEnv.NEXT_PUBLIC_SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      fetch: (input, init) => fetch(input, { ...init, signal: AbortSignal.timeout(SUPABASE_TIMEOUT_MS) }),
    },
  });
}

/**
 * Etiqueta de caché de UNA imagen: `media-depth:` y los 16 primeros hex de
 * sha1(source_key). La tarea de Actions (3D-2) calcula lo mismo
 * (`hashlib.sha1(key.encode()).hexdigest()[:16]`) y vacía solo esas fichas.
 */
export function mediaDepthTag(sourceKey: string): string {
  return `${MEDIA_DEPTH_TAG_PREFIX}${createHash("sha1").update(sourceKey, "utf8").digest("hex").slice(0, 16)}`;
}

async function readRow(sourceKey: string): Promise<SalaDepthRow | null> {
  const { data, error } = await anonClient()
    .from("media_depth")
    .select("source_key, status, mask_path, depth_path, width, height, computed_at")
    .eq("source_key", sourceKey)
    .eq("status", "ready")
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data ?? null;
}

/** La fila de una imagen, en la caché de datos con su propia etiqueta. */
function cachedRow(sourceKey: string): Promise<SalaDepthRow | null> {
  return unstable_cache(readRow, ["media-depth-v2", sourceKey], {
    revalidate: DAY_SECONDS,
    tags: [mediaDepthTag(sourceKey)],
  })(sourceKey);
}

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
    const depth = toSalaDepth(await cachedRow(sourceKey));
    return depth && depth.sourceKey === sourceKey ? depth : null;
  } catch (e) {
    failedUntil = Date.now() + SALA_DEPTH_BACKOFF_MS;
    log.warn(`sin mapas de la sala · ${e instanceof Error ? e.message : String(e)}`);
    return null;
  }
}
