// ============================================================
// KULTURA — GET /api/sala/depth-sources?ids=movie_603,game_3498 (fase 8.5, 3D-2a)
//
// Para la tarea de GitHub Actions que calcula los mapas de profundidad de la
// ficha: qué imagen pinta la sala de cada obra y con qué clave
// (`depthSourceKey`). Solo datos del catálogo, nunca de usuarios.
//
// Cada id puede costar llamadas a los proveedores, así que va protegida con
// `REVALIDATE_SECRET` (el que ya comparten Vercel y Actions); sin él
// configurado, la ruta no existe (404).
// ============================================================

import { NextRequest, NextResponse } from "next/server";
import { hasBearerSecret } from "@/lib/api/bearer-secret";
import { clientIp } from "@/lib/api/discover-params";
import { checkRateLimitDistributed } from "@/lib/rate-limit";
import { loadDepthSource, type DepthSource } from "@/lib/sala/depth-source";

export const dynamic = "force-dynamic";
/** Con la caché fría, un anime puede esperar 5 s a su cruce con TMDB. */
export const maxDuration = 60;

const LIMIT = { windowMs: 60_000, max: 30 };
/** Obras por llamada (la tarea trocea su lote). */
const MAX_IDS = 20;
/** Obras a la vez: sin ráfagas contra los proveedores. */
const CONCURRENCY = 4;

const NO_STORE = { "Cache-Control": "no-store" };

export async function GET(request: NextRequest) {
  const secret = process.env.REVALIDATE_SECRET;
  if (!secret) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const rl = await checkRateLimitDistributed(`${clientIp(request.headers)}:depth-sources`, LIMIT);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many requests" },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } }
    );
  }
  if (!hasBearerSecret(request.headers, secret)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const raw = request.nextUrl.searchParams.get("ids") ?? "";
  const ids = [...new Set(raw.split(",").map((s) => s.trim()).filter(Boolean))];
  if (ids.length === 0 || ids.length > MAX_IDS) {
    return NextResponse.json({ error: `ids: de 1 a ${MAX_IDS}` }, { status: 400, headers: NO_STORE });
  }

  const sources = new Array<DepthSource>(ids.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(CONCURRENCY, ids.length) }, async () => {
      while (next < ids.length) {
        const i = next++;
        sources[i] = await loadDepthSource(ids[i]);
      }
    })
  );
  return NextResponse.json({ sources }, { headers: NO_STORE });
}
