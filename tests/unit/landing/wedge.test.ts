// F1 (D2): cada mini-landing de cuña tiene siempre una portada vertical de su formato.
import { describe, it, expect } from "vitest";
import { buildLandingScenes, FALLBACK_MEDIA } from "@/lib/landing/scenes";
import { pickWedgePoster, WEDGE_TYPES } from "@/lib/landing/wedge";
import { WEDGES } from "@/lib/analytics/attribution";
import { contrast, sceneColors } from "@/lib/landing/scene-color";

describe("pickWedgePoster", () => {
  it.each(WEDGES)("%s: con la tabla vacía usa el respaldo, vertical y del formato de la cuña", (wedge) => {
    const m = pickWedgePoster(buildLandingScenes([]), wedge);
    expect(m).toBeTruthy();
    expect(WEDGE_TYPES[wedge]).toContain(m.type);
    expect(m.height).toBeGreaterThan(m.width);
  });

  it("prefiere la imagen de la semana y el formato preferido (tv antes que movie)", () => {
    const week = FALLBACK_MEDIA.filter((m) => m.slot === "feature").map((m) => ({ ...m, image: `/week/${m.position}.jpg` }));
    const m = pickWedgePoster(buildLandingScenes(week), "series");
    expect(m.type).toBe("tv");
    expect(m.image.startsWith("/week/")).toBe(true);
  });

  it("nunca usa las imágenes del ranking (la portada ya no las pinta)", () => {
    for (const wedge of WEDGES) expect(pickWedgePoster(buildLandingScenes([]), wedge).slot).not.toBe("ranking");
  });
});

describe("CTA de la cuña sobre el color de la escena (sceneColors)", () => {
  it.each(WEDGES)("%s: el CTA del respaldo cumple 4,5:1 (WCAG AA)", (wedge) => {
    const { accent } = pickWedgePoster(buildLandingScenes([]), wedge);
    const { bg, ink } = sceneColors(accent);
    expect(contrast(bg, ink)).toBeGreaterThanOrEqual(4.5);
  });
});
