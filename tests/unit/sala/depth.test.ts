// ============================================================
// Fase 8.5 · 3D-3a: lectura de `media_depth` en el servidor. Sin tabla (la
// migración de 3D-1 aún no está en producción) o con cualquier fallo, la
// ficha sale en 2D y no pregunta otra vez en cada visita.
// ============================================================

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { cacheCalls, state } = vi.hoisted(() => ({
  cacheCalls: [] as Array<{ keys: string[]; opts: { tags?: string[]; revalidate?: number } }>,
  state: {
    result: { data: null as unknown, error: null as null | { message: string } },
    queries: 0,
    filters: [] as Array<[string, string]>,
    table: "",
    key: "",
  },
}));

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({
  unstable_cache: (fn: unknown, keys: string[], opts: { tags?: string[]; revalidate?: number }) => {
    cacheCalls.push({ keys, opts });
    return fn;
  },
}));
vi.mock("@/lib/env.public", () => ({
  publicEnv: { NEXT_PUBLIC_SUPABASE_URL: "https://abc.supabase.co/", NEXT_PUBLIC_SUPABASE_ANON_KEY: "anon-de-prueba" },
}));
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => {
    throw new Error("la lectura de mapas no usa la clave de servicio");
  },
}));
vi.mock("@supabase/supabase-js", () => {
  const q = {
    select: () => q,
    eq: (c: string, v: string) => {
      state.filters.push([c, v]);
      return q;
    },
    maybeSingle: () => q,
    then: (res: (v: unknown) => unknown) => {
      state.queries++;
      return Promise.resolve(state.result).then(res);
    },
  };
  return {
    createClient: (_url: string, key: string) => ({
      from: (t: string) => {
        state.key = key;
        state.table = t;
        return q;
      },
    }),
  };
});

import { getSalaDepth, mediaDepthTag, resetSalaDepthBackoff } from "@/lib/sala/depth";
import { salaDepthPublicUrl, toSalaDepth, SALA_DEPTH_MAX_AGE_DAYS } from "@/lib/sala/depth-map";
import { isRevalidatableTag } from "@/lib/best/cache-tags";

const now = Date.parse("2026-12-09T12:00:00Z");
const row = {
  source_key: "tmdb/abc.jpg",
  status: "ready",
  mask_path: "tmdb/0123456789abcdef.m.png",
  depth_path: "tmdb/0123456789abcdef.d.jpg",
  width: 1280,
  height: 720,
  computed_at: "2026-12-01T00:00:00Z",
};

beforeEach(() => {
  resetSalaDepthBackoff();
  state.result = { data: null, error: null };
  state.queries = 0;
  state.filters = [];
  vi.useFakeTimers({ now });
});
afterEach(() => vi.useRealTimers());

describe("toSalaDepth", () => {
  it("una fila lista: las URL públicas del bucket «sala-depth»", () => {
    expect(toSalaDepth(row, now)).toEqual({
      sourceKey: "tmdb/abc.jpg",
      mask: "https://abc.supabase.co/storage/v1/object/public/sala-depth/tmdb/0123456789abcdef.m.png",
      depth: "https://abc.supabase.co/storage/v1/object/public/sala-depth/tmdb/0123456789abcdef.d.jpg",
      width: 1280,
      height: 720,
    });
    expect(salaDepthPublicUrl("/a/b.png")).toBe("https://abc.supabase.co/storage/v1/object/public/sala-depth/a/b.png");
  });

  it("rechazada, fallida, sin rutas, sin tamaño o con rutas raras: nada", () => {
    expect(toSalaDepth({ ...row, status: "rejected" }, now)).toBeNull();
    expect(toSalaDepth({ ...row, status: "failed" }, now)).toBeNull();
    expect(toSalaDepth({ ...row, mask_path: null }, now)).toBeNull();
    expect(toSalaDepth({ ...row, width: 0 }, now)).toBeNull();
    expect(toSalaDepth({ ...row, depth_path: "../otro/x.jpg" }, now)).toBeNull();
    expect(toSalaDepth({ ...row, mask_path: "a b.png" }, now)).toBeNull();
    expect(toSalaDepth(null, now)).toBeNull();
  });

  it(`caducada (más de ${SALA_DEPTH_MAX_AGE_DAYS} días): nada, aunque la tarea no la haya borrado`, () => {
    const day = 24 * 60 * 60 * 1000;
    expect(toSalaDepth({ ...row, computed_at: new Date(now - 179 * day).toISOString() }, now)).not.toBeNull();
    expect(toSalaDepth({ ...row, computed_at: new Date(now - 181 * day).toISOString() }, now)).toBeNull();
    expect(toSalaDepth({ ...row, computed_at: null }, now)).toBeNull();
  });
});

describe("getSalaDepth", () => {
  it("lee por clave, solo las listas, con caché de un día y una etiqueta que /api/revalidate acepta", async () => {
    state.result = { data: row, error: null };
    await expect(getSalaDepth("tmdb/abc.jpg")).resolves.toMatchObject({ sourceKey: "tmdb/abc.jpg", width: 1280 });
    expect(state.table).toBe("media_depth");
    expect(state.key).toBe("anon-de-prueba");
    expect(state.filters).toEqual([
      ["source_key", "tmdb/abc.jpg"],
      ["status", "ready"],
    ]);
    const call = cacheCalls.find((c) => c.keys[0].startsWith("media-depth"));
    expect(call?.keys).toContain("tmdb/abc.jpg");
    expect(call?.opts.tags).toEqual([mediaDepthTag("tmdb/abc.jpg")]);
    expect(call?.opts.revalidate).toBe(60 * 60 * 24);
    expect(isRevalidatableTag(mediaDepthTag("tmdb/abc.jpg"))).toBe(true);
  });

  it("una etiqueta por imagen: sha1 de la clave, 16 hex (la tarea de Actions calcula lo mismo)", () => {
    // sha1("tmdb/abc.jpg") en Python: hashlib.sha1(b"tmdb/abc.jpg").hexdigest()[:16]
    expect(mediaDepthTag("tmdb/abc.jpg")).toBe("media-depth:6134119c901c9f11");
    expect(mediaDepthTag("tmdb/abc.jpg")).not.toBe(mediaDepthTag("tmdb/abd.jpg"));
    expect(isRevalidatableTag("media-depth")).toBe(false);
    expect(isRevalidatableTag("media-depth:XYZ")).toBe(false);
    expect(isRevalidatableTag("media-depth:0123456789abcdef0")).toBe(false);
  });

  it("sin fila: 2D", async () => {
    await expect(getSalaDepth("tmdb/abc.jpg")).resolves.toBeNull();
  });

  it("sin clave o de otro proveedor: ni pregunta", async () => {
    await expect(getSalaDepth(null)).resolves.toBeNull();
    await expect(getSalaDepth("anilist/x.jpg")).resolves.toBeNull();
    expect(state.queries).toBe(0);
  });

  it("una fila de otra imagen no vale", async () => {
    state.result = { data: { ...row, source_key: "tmdb/otra.jpg" }, error: null };
    await expect(getSalaDepth("tmdb/abc.jpg")).resolves.toBeNull();
  });

  it("tabla ausente: no lanza, sale en 2D y no vuelve a preguntar en 5 minutos", async () => {
    state.result = { data: null, error: { message: 'relation "public.media_depth" does not exist' } };
    await expect(getSalaDepth("tmdb/abc.jpg")).resolves.toBeNull();
    await expect(getSalaDepth("tmdb/abc.jpg")).resolves.toBeNull();
    expect(state.queries).toBe(1);
    vi.setSystemTime(now + 5 * 60 * 1000 + 1);
    state.result = { data: row, error: null };
    await expect(getSalaDepth("tmdb/abc.jpg")).resolves.not.toBeNull();
    expect(state.queries).toBe(2);
  });
});
