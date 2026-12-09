/**
 * F6: el título de la sala de la ficha (y el original, pequeño) se lee sobre
 * cualquier imagen, también una blanca del todo. La sala pinta, de abajo
 * arriba: la imagen, el velo con el fondo de la paleta (`SALA_STAGE_VEIL`),
 * un negro fijo (`SALA_FICHA_SCRIM`) y la tinta (`--sala-ink`, tema oscuro).
 * Se mide el peor caso, una imagen blanca, con la paleta neutra y con las
 * paletas que salen de 300 portadas claras, y también sin contar el velo
 * (el negro fijo solo ya tiene que bastar).
 */
import { describe, expect, it } from "vitest";
import { SALA_STAGE_VEIL } from "@/components/sala/SalaStage";
import { SALA_FICHA_SCRIM, salaFichaTitleLang } from "@/components/media/sala/SalaFichaHero";
import { blend, contrastRatio, toSrgb, type Rgb } from "@/lib/design/color";
import { NEUTRAL_PALETTE, paletteFromPixels, type ImagePalette } from "@/lib/design/image-palette";

const WHITE: Rgb = [255, 255, 255];
const BLACK: Rgb = [0, 0, 0];

function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Una portada clara: de 1 a 4 colores con todos los canales por encima de 180. */
function lightCover(rnd: () => number): number[] {
  const colors = Array.from({ length: 1 + Math.floor(rnd() * 4) }, () => [
    180 + rnd() * 75,
    180 + rnd() * 75,
    180 + rnd() * 75,
  ]);
  const data: number[] = [];
  for (let i = 0; i < 64 * 64; i++) {
    const c = colors[i % colors.length];
    data.push(c[0], c[1], c[2], 255);
  }
  return data;
}

function titleContrast(palette: ImagePalette, image: Rgb, veil: number): number {
  const ink = toSrgb(palette.dark.ink)!;
  const background = toSrgb(palette.dark.background)!;
  // El velo sobre la imagen y, encima, el negro fijo.
  return contrastRatio(ink, blend(BLACK, blend(background, image, veil), SALA_FICHA_SCRIM));
}

describe("sala de la ficha: contraste del título sobre una imagen clara (F6)", () => {
  const palettes: ImagePalette[] = [NEUTRAL_PALETTE];
  const rnd = seeded(6);
  for (let n = 0; n < 300; n++) palettes.push(paletteFromPixels(lightCover(rnd)));

  it("con el velo, el original (pequeño) pasa de 4,5:1 sobre blanco", () => {
    for (const p of palettes) expect(titleContrast(p, WHITE, SALA_STAGE_VEIL)).toBeGreaterThanOrEqual(4.5);
  });

  it("sin contar el velo, el negro fijo solo deja el título a 3:1 y el original a 4,5:1", () => {
    for (const p of palettes) expect(titleContrast(p, WHITE, 0)).toBeGreaterThanOrEqual(4.5);
  });
});

describe("salaFichaTitleLang: `lang` en el h1 (F6)", () => {
  // Como los deja el normalizador: `originalTitle` vacío cuando coincide con el título.
  it("TMDB sin traducción: el título es el original y lleva su idioma", () => {
    expect(salaFichaTitleLang({ type: "movie", title: "기생충", metadata: { originalLanguage: "ko" } }, "es")).toBe("ko");
    expect(salaFichaTitleLang({ type: "tv", title: "The Wire", metadata: { originalLanguage: "en" } }, "es")).toBe("en");
    expect(salaFichaTitleLang({ type: "movie", title: "無間道", metadata: { originalLanguage: "cn" } }, "es")).toBe("yue");
  });
  it("AniList con el nativo como título (sin inglés ni romaji): japonés, también solo con kanji", () => {
    expect(salaFichaTitleLang({ type: "anime", title: "進撃の巨人", metadata: { nativeTitle: "進撃の巨人" } }, "es")).toBe("ja");
    expect(salaFichaTitleLang({ type: "manga", title: "蟲師", metadata: { nativeTitle: "蟲師" } }, "es")).toBe("ja");
  });
  it("sin idioma declarado, el de la escritura (hangul, kana)", () => {
    expect(salaFichaTitleLang({ type: "book", title: "채식주의자" }, "es")).toBe("ko");
  });
  it("no lo marca si está traducido, si es el romaji, si coincide con la interfaz o si no se sabe", () => {
    expect(
      salaFichaTitleLang({ type: "movie", title: "Parásitos", originalTitle: "기생충", metadata: { originalLanguage: "ko" } }, "es")
    ).toBeUndefined();
    expect(
      salaFichaTitleLang({ type: "anime", title: "Shingeki no Kyojin", metadata: { nativeTitle: "進撃の巨人" } }, "es")
    ).toBeUndefined();
    expect(salaFichaTitleLang({ type: "tv", title: "The Wire", metadata: { originalLanguage: "en" } }, "en")).toBeUndefined();
    expect(salaFichaTitleLang({ type: "movie", title: "Amélie", metadata: { originalLanguage: "xx" } }, "es")).toBeUndefined();
    expect(salaFichaTitleLang({ type: "game", title: "Hades" }, "es")).toBeUndefined();
  });
});
