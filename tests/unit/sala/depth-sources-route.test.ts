/**
 * GET /api/sala/depth-sources (fase 8.5, 3D-2a): la imagen de la sala de cada
 * obra para la tarea que calcula sus mapas. Protegida y con la misma elección
 * que la ficha.
 */
// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import type { MediaItem } from "@/types/media";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/media/detail-data", () => ({ loadMediaDetailResult: vi.fn() }));
vi.mock("@/lib/media/sala-extras", () => ({ loadSalaFichaExtras: vi.fn() }));

import { GET } from "@/app/api/sala/depth-sources/route";
import { loadMediaDetailResult } from "@/lib/media/detail-data";
import { loadSalaFichaExtras } from "@/lib/media/sala-extras";
import { _resetStoreForTests } from "@/lib/rate-limit";

const SECRET = "s3cret-de-prueba";
const TMDB = "https://image.tmdb.org/t/p/w1280";
const RAWG = "https://media.rawg.io/media/games/b45/b45575f34285f2c4479c9a5f719d972e.jpg";

const get = (ids: string | null, auth: string | null = `Bearer ${SECRET}`) =>
  GET(
    new NextRequest(`http://localhost/api/sala/depth-sources${ids === null ? "" : `?ids=${ids}`}`, {
      headers: auth ? { authorization: auth } : {},
    })
  );
const ficha = (item: Partial<MediaItem>) =>
  ({ status: "ok", data: { item, providers: [] } }) as unknown as Awaited<ReturnType<typeof loadMediaDetailResult>>;

beforeEach(() => {
  vi.clearAllMocks();
  _resetStoreForTests();
  process.env.REVALIDATE_SECRET = SECRET;
  vi.mocked(loadSalaFichaExtras).mockResolvedValue({});
});
afterEach(() => {
  delete process.env.REVALIDATE_SECRET;
});

describe("GET /api/sala/depth-sources", () => {
  it("sin el secreto configurado no existe; sin credencial o con otra, 401 y no pregunta a nadie", async () => {
    expect((await get("movie_1", null)).status).toBe(401);
    expect((await get("movie_1", "Bearer otro")).status).toBe(401);
    delete process.env.REVALIDATE_SECRET;
    expect((await get("movie_1")).status).toBe(404);
    expect(loadMediaDetailResult).not.toHaveBeenCalled();
  });

  it("pide de 1 a 20 ids", async () => {
    expect((await get(null)).status).toBe(400);
    expect((await get(",,")).status).toBe(400);
    expect((await get(Array.from({ length: 21 }, (_, i) => `movie_${i + 1}`).join(","))).status).toBe(400);
    expect(loadMediaDetailResult).not.toHaveBeenCalled();
  });

  it("la apaisada sin rótulo de la sala manda sobre la de la ficha, como en la página", async () => {
    vi.mocked(loadMediaDetailResult).mockResolvedValue(ficha({ type: "movie", backdrop: `${TMDB}/con.jpg` }));
    vi.mocked(loadSalaFichaExtras).mockResolvedValue({ backdrop: `${TMDB}/sin.jpg` });
    const res = await get("movie_603");
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(await res.json()).toEqual({
      sources: [{ id: "movie_603", status: "ok", key: "tmdb/sin.jpg", src: `${TMDB}/sin.jpg` }],
    });
  });

  it("conserva el orden, quita repetidos y dice por qué no hay imagen", async () => {
    vi.mocked(loadMediaDetailResult).mockImplementation(async (type, id) => {
      if (type === "game") return ficha({ type: "game", poster: RAWG });
      if (id === "2") return ficha({ type: "tv", poster: `${TMDB}/p.jpg` });
      if (id === "3") return ficha({ type: "tv", backdrop: "https://s4.anilist.co/file/a.jpg" });
      if (id === "4") return { status: "unavailable" };
      if (id === "5") throw new Error("fallo inesperado");
      return { status: "missing" };
    });
    const res = await get("game_1,tv_2,tv_3,tv_4,tv_5,tv_6,cosa_7,book_OL1W,game_1");
    const { sources } = (await res.json()) as { sources: Array<{ id: string; status: string; key?: string }> };
    expect(sources.map((s) => [s.id, s.status])).toEqual([
      ["game_1", "ok"],
      ["tv_2", "no-image"],
      ["tv_3", "unsupported"],
      ["tv_4", "unavailable"],
      ["tv_5", "unavailable"],
      ["tv_6", "missing"],
      ["cosa_7", "missing"],
      ["book_OL1W", "missing"],
    ]);
    expect(sources[0].key).toBe("rawg/games/b45/b45575f34285f2c4479c9a5f719d972e.jpg");
  });
});
