// ============================================================
// KULTURA — GET /landing/week/2026-11-09/hero-0.jpg
//
// Las imágenes semanales de la portada viven en el bucket público «landing»
// de Supabase, cuyo cupo de tráfico es pequeño (5 GB al mes en el plan
// gratuito). Aquí salen por nuestro dominio y las guarda el CDN: Supabase
// solo las sirve la primera vez, no en cada visita.
//
// Solo se aceptan nombres con la forma que escribe la tarea semanal
// (scripts/landing-media/build.py): fecha y archivo `.jpg`, sin barras. La
// ruta lleva punto, así que no pasa por el middleware.
// ============================================================

import { publicEnv } from "@/lib/env.public";
import { createLogger } from "@/lib/logger";

const log = createLogger("landing-week");

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const FILE_RE = /^[a-z0-9_-]{1,40}\.jpg$/;
const TIMEOUT_MS = 8000;
const HIT = "public, max-age=31536000, s-maxage=31536000, immutable";
const MISS = "public, max-age=0, s-maxage=60";

const notFound = () => new Response(null, { status: 404, headers: { "Cache-Control": MISS } });

export async function GET(_request: Request, { params }: { params: Promise<{ date: string; file: string }> }) {
  const { date, file } = await params;
  if (!DATE_RE.test(date) || !FILE_RE.test(file)) return notFound();

  const base = publicEnv.NEXT_PUBLIC_SUPABASE_URL.replace(/\/$/, "");
  try {
    const upstream = await fetch(`${base}/storage/v1/object/public/landing/${date}/${file}`, {
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    const type = upstream.headers.get("content-type") ?? "";
    if (!upstream.ok || !type.startsWith("image/")) return notFound();
    return new Response(await upstream.arrayBuffer(), {
      headers: { "Content-Type": type, "Cache-Control": HIT, "X-Content-Type-Options": "nosniff" },
    });
  } catch (e) {
    log.warn(`sin imagen ${date}/${file} · ${e instanceof Error ? e.message : String(e)}`);
    return new Response(null, { status: 502, headers: { "Cache-Control": "no-store" } });
  }
}
