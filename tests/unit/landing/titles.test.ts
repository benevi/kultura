// Títulos de la portada en inglés: los de películas y series salen de TMDB.
import { describe, it, expect, vi, beforeEach } from "vitest";

const { getMovie, getTV } = vi.hoisted(() => ({ getMovie: vi.fn(), getTV: vi.fn() }));
vi.mock("next/cache", () => ({ unstable_cache: <T>(fn: T) => fn }));
vi.mock("@/lib/api/tmdb", () => ({ getMovie, getTV }));

import { buildLandingScenes, FALLBACK_MEDIA } from "@/lib/landing/scenes";
import { localizeScenes, localizeTitles } from "@/lib/landing/titles";

beforeEach(() => {
  getMovie.mockReset().mockResolvedValue({ title: "Swapped" });
  getTV.mockReset().mockResolvedValue({ name: "Dexter: Resurrection" });
});

describe("títulos de la portada", () => {
  it("en español no pregunta nada ni cambia nada", async () => {
    const scenes = buildLandingScenes([]);
    expect(await localizeScenes(scenes, "es")).toBe(scenes);
    expect(getMovie).not.toHaveBeenCalled();
  });

  it("en inglés cambia películas y series; el resto se queda", async () => {
    const en = await localizeScenes(buildLandingScenes([]), "en");
    expect(getTV).toHaveBeenCalledWith(259909, "en");
    expect(en.hero[0].title).toBe("Dexter: Resurrection");
    expect(en.hero[1].title).toBe("Swapped");
    expect(en.feature[3].title).toBe("Valheim");
  });

  it("acepta el id con prefijo", async () => {
    await localizeTitles([{ ...FALLBACK_MEDIA[1], externalId: "movie_550" }], "en");
    expect(getMovie).toHaveBeenCalledWith(550, "en");
  });

  it("si TMDB falla o no da título, se queda el guardado", async () => {
    getMovie.mockRejectedValue(new Error("caído"));
    const [m] = await localizeTitles([FALLBACK_MEDIA[1]], "en");
    expect(m.title).toBe(FALLBACK_MEDIA[1].title);
  });
});
