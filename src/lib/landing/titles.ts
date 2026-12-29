// ============================================================
// KULTURA — Títulos de las imágenes de la portada en el idioma de la página
//
// La tarea semanal guarda un solo título, en español. En las páginas en
// inglés, el de películas y series se pide a TMDB por su id (una vez por
// semana y título). El resto de proveedores ya da su título de siempre.
// Nunca lanza: si TMDB falla, se queda el título guardado.
// ============================================================

import { unstable_cache } from "next/cache";
import { getMovie, getTV } from "@/lib/api/tmdb";
import { LANDING_MEDIA_CACHE_TAG } from "@/lib/best/cache-tags";
import type { LandingMedia } from "./media";
import type { LandingScenes } from "./scenes";

const WEEK_SECONDS = 60 * 60 * 24 * 7;

const englishTitle = unstable_cache(
  async (type: "movie" | "tv", id: number): Promise<string> => {
    const title = type === "movie" ? (await getMovie(id, "en")).title : (await getTV(id, "en")).name;
    // Sin título se lanza para no guardar el hueco una semana.
    if (!title) throw new Error(`sin título en inglés: ${type} ${id}`);
    return title;
  },
  ["landing-title-en-v1"],
  { revalidate: WEEK_SECONDS, tags: [LANDING_MEDIA_CACHE_TAG] },
);

/** Las mismas imágenes, con el título en `locale`. */
export async function localizeTitles(media: LandingMedia[], locale: string): Promise<LandingMedia[]> {
  if (locale !== "en") return media;
  return Promise.all(
    media.map(async (m) => {
      const id = /^(?:movie_|tv_)?(\d+)$/.exec(m.externalId)?.[1];
      if ((m.type !== "movie" && m.type !== "tv") || !id) return m;
      try {
        return { ...m, title: await englishTitle(m.type, Number(id)) };
      } catch {
        return m;
      }
    }),
  );
}

/** Lo mismo para todas las secciones de la portada que enseñan un título. */
export async function localizeScenes(scenes: LandingScenes, locale: string): Promise<LandingScenes> {
  if (locale !== "en") return scenes;
  const [hero, feature, step, day] = await Promise.all(
    [scenes.hero, scenes.feature, scenes.step, scenes.day].map((list) => localizeTitles(list, locale)),
  );
  return { ...scenes, hero, feature, step, day };
}
