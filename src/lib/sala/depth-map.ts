// ============================================================
// KULTURA — Los mapas de una imagen de la sala, tal como los usa la ficha
// (fase 8.5, 3D-3a). Sin dependencias de servidor: el tipo lo comparten la
// lectura (`depth.ts`) y la isla del 3D.
// ============================================================

import { publicEnv } from "@/lib/env.public";

/** Bucket público de los mapas (migración `20261231000012_media_depth.sql`). */
export const SALA_DEPTH_BUCKET = "sala-depth";

/**
 * Los mapas caducan a los 180 días (TMDB §1.C: caché de 6 meses como mucho;
 * decisión del 09-12-2026). La tarea los borra; la ficha, por si la tarea no
 * ha pasado, tampoco usa los que ya caducaron.
 */
export const SALA_DEPTH_MAX_AGE_DAYS = 180;

/** Lo que la ficha necesita de una fila `ready` de `media_depth`. */
export interface SalaDepth {
  /** `tmdb/…` o `rawg/…`: la imagen de la que salieron (`depth-key.ts`). */
  sourceKey: string;
  /** Máscara de la figura (PNG en gris): lo que pasa por delante del título. */
  mask: string;
  /** Profundidad (JPEG en gris): el parallax. */
  depth: string;
  /** Tamaño de la imagen procesada. */
  width: number;
  height: number;
}

/** Una fila de `media_depth` (solo las columnas que se leen). */
export interface SalaDepthRow {
  source_key: string;
  status: string;
  mask_path: string | null;
  depth_path: string | null;
  width: number | null;
  height: number | null;
  computed_at: string | null;
}

/** URL pública de un archivo del bucket «sala-depth». */
export function salaDepthPublicUrl(path: string): string {
  const base = publicEnv.NEXT_PUBLIC_SUPABASE_URL.replace(/\/$/, "");
  const clean = path
    .replace(/^\/+/, "")
    .split("/")
    .map((p) => encodeURIComponent(p))
    .join("/");
  return `${base}/storage/v1/object/public/${SALA_DEPTH_BUCKET}/${clean}`;
}

const PATH = /^[A-Za-z0-9._/-]+$/;
const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Fila → mapas para la ficha, o `null` si no sirve: no está lista, le faltan
 * rutas o tamaño, las rutas son raras o ya caducó (`now` para los tests).
 */
export function toSalaDepth(row: SalaDepthRow | null | undefined, now = Date.now()): SalaDepth | null {
  if (!row || row.status !== "ready") return null;
  const { mask_path: mask, depth_path: depth, width, height } = row;
  if (!mask || !depth || !PATH.test(mask) || !PATH.test(depth) || mask.includes("..") || depth.includes("..")) return null;
  if (!width || !height || width <= 0 || height <= 0) return null;
  const computed = row.computed_at ? Date.parse(row.computed_at) : NaN;
  if (!Number.isFinite(computed) || now - computed > SALA_DEPTH_MAX_AGE_DAYS * DAY_MS) return null;
  return {
    sourceKey: row.source_key,
    mask: salaDepthPublicUrl(mask),
    depth: salaDepthPublicUrl(depth),
    width,
    height,
  };
}
