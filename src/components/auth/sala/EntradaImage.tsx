// ============================================================
// KULTURA — La imagen de la columna de escritorio de la entrada en «Sala»
// (fase 8.5 En1; compartida con la contraseña nueva en En2).
//
// La primera del hueco `hero` de la landing de la semana, o su respaldo
// local. Su pie dice qué es: «título · formato · año». Quien la pinta la pone
// en su propio `<Suspense>`: si la consulta tarda o falla, el formulario ya
// está pintado.
// ============================================================

import { getLocale, getTranslations } from "next-intl/server";
import { getLandingMedia } from "@/lib/landing/media";
import { buildLandingScenes } from "@/lib/landing/scenes";
import { localizeTitles } from "@/lib/landing/titles";
import { SalaAuthImage } from "./SalaAuthShell";

const FORMATS = new Set(["movie", "tv", "anime", "manga", "game", "book", "comic"]);

export async function EntradaImage() {
  const [media, tm, locale] = await Promise.all([getLandingMedia(), getTranslations("media"), getLocale()]);
  const [hero] = await localizeTitles([buildLandingScenes(media).hero[0]], locale);
  const parts = [hero.title];
  if (FORMATS.has(hero.type)) parts.push(tm(hero.type as "movie"));
  if (hero.year) parts.push(String(hero.year));
  return <SalaAuthImage src={hero.image} focus={hero.focus} caption={parts.join(" · ")} />;
}
