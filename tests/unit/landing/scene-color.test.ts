// A5 (En0d): el botón de la escena elige tinta por contraste y, si ninguna
// llega a 4,5:1, ajusta el fondo lo justo.
import { describe, it, expect } from "vitest";
import { buildLandingScenes, FALLBACK_MEDIA } from "@/lib/landing/scenes";
import { bestInk, contrast, INK_DARK, INK_LIGHT, SCENE_FALLBACK, sceneColors } from "@/lib/landing/scene-color";

describe("sceneColors", () => {
  it("contraste WCAG conocido: negro y blanco 21:1", () => {
    expect(contrast("#000000", "#ffffff")).toBeCloseTo(21, 5);
  });

  it.each(buildLandingScenes([]).hero.map((m) => m.accent))("escena de respaldo %s: ≥ 4,5:1", (accent) => {
    const { bg, ink } = sceneColors(accent);
    expect(contrast(bg, ink)).toBeGreaterThanOrEqual(4.5);
  });

  it("todos los colores del respaldo, también los de las ventanas", () => {
    for (const m of FALLBACK_MEDIA) {
      const { bg, ink } = sceneColors(m.accent);
      expect(contrast(bg, ink), m.accent).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("el caso de la auditoría: #0b93a9 con tinta clara daba 3,25:1; ahora pasa", () => {
    expect(contrast("#0b93a9", INK_LIGHT)).toBeLessThan(4.5);
    const { bg, ink } = sceneColors("#0b93a9");
    expect(contrast(bg, ink)).toBeGreaterThanOrEqual(4.5);
  });

  it("con #4c7a6b ninguna tinta llega: basta aclarar poco, así que tinta oscura", () => {
    expect(contrast("#4c7a6b", INK_LIGHT)).toBeLessThan(4.5);
    expect(contrast("#4c7a6b", INK_DARK)).toBeLessThan(4.5);
    const { bg, ink } = sceneColors("#4c7a6b");
    expect(ink).toBe(INK_DARK);
    expect(contrast(bg, ink)).toBeGreaterThanOrEqual(4.5);
    expect(bg).not.toBe("#4c7a6b");
  });

  it("si el color ya llega, no lo toca", () => {
    expect(sceneColors("#eb793a")).toEqual({ bg: "#eb793a", ink: bestInk("#eb793a") });
    expect(sceneColors("#1a1a6e")).toEqual({ bg: "#1a1a6e", ink: INK_LIGHT });
  });

  it("cualquier color: siempre ≥ 4,5:1 (rejilla de los tres canales)", () => {
    const steps = [0, 0x22, 0x44, 0x66, 0x77, 0x88, 0x99, 0xaa, 0xcc, 0xee, 0xff];
    const h = (v: number) => v.toString(16).padStart(2, "0");
    for (const r of steps) for (const g of steps) for (const b of steps) {
      const hex = `#${h(r)}${h(g)}${h(b)}`;
      const { bg, ink } = sceneColors(hex);
      expect(contrast(bg, ink), hex).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("un color no válido cae en el respaldo", () => {
    expect(sceneColors("rojo").bg).toBe(SCENE_FALLBACK);
  });
});
