/**
 * @vitest-environment node
 *
 * Fase 8.5 · M1 — los SVG de `public/brand/` son exactamente lo que genera
 * `src/lib/brand/sala-logo.ts`, y la tinta del logo guarda el contraste
 * medido en la propuesta (D1 «Bloque»). Para regenerarlos:
 * `npm run brand:sala` (este test con `-u`; luego los PNG con
 * `node scripts/gen-sala-brand.mjs`).
 */
import { describe, expect, it } from "vitest";
import { resolve } from "path";
import { parseHex, contrastRatio } from "@/lib/design/color";
import { SALA_COLOR } from "@/lib/design/sala-tokens";
import { salaBrandFiles, SALA_LOGO_INK, SALA_ICON_BACKGROUND, SALA_ICON_SCALE, SALA_WORD_BOX, SALA_WORD_PATH } from "@/lib/brand/sala-logo";

/**
 * Caja exacta de un trazado con m/h/v/l/q/z (relativos o absolutos), los
 * comandos que usa el logo; con las Bézier cuadráticas, sus extremos.
 */
function pathBox(d: string) {
  const toks = d.match(/[a-zA-Z]|-?(?:\d+\.?\d*|\.\d+)/g) ?? [];
  let i = 0, cmd = "", x = 0, y = 0, sx = 0, sy = 0;
  const xs: number[] = [], ys: number[] = [];
  const add = (px: number, py: number) => { xs.push(px); ys.push(py); };
  const n = () => Number(toks[i++]);
  const quadExt = (p0: number, p1: number, p2: number) => {
    const den = p0 - 2 * p1 + p2;
    if (den === 0) return [];
    const t = (p0 - p1) / den;
    return t > 0 && t < 1 ? [(1 - t) ** 2 * p0 + 2 * (1 - t) * t * p1 + t * t * p2] : [];
  };
  while (i < toks.length) {
    if (/[a-zA-Z]/.test(toks[i])) cmd = toks[i++];
    const rel = cmd === cmd.toLowerCase();
    switch (cmd.toLowerCase()) {
      case "m": case "l": { const a = n(), b = n(); x = rel ? x + a : a; y = rel ? y + b : b; if (cmd.toLowerCase() === "m") { sx = x; sy = y; cmd = rel ? "l" : "L"; } add(x, y); break; }
      case "h": { const a = n(); x = rel ? x + a : a; add(x, y); break; }
      case "v": { const b = n(); y = rel ? y + b : b; add(x, y); break; }
      case "q": {
        const c1 = n(), c2 = n(), e1 = n(), e2 = n();
        const cx = rel ? x + c1 : c1, cy = rel ? y + c2 : c2, ex = rel ? x + e1 : e1, ey = rel ? y + e2 : e2;
        quadExt(x, cx, ex).forEach((v) => xs.push(v)); quadExt(y, cy, ey).forEach((v) => ys.push(v));
        x = ex; y = ey; add(x, y); break;
      }
      case "z": { x = sx; y = sy; break; }
      default: throw new Error(`comando no previsto: ${cmd}`);
    }
  }
  return { x: Math.min(...xs), y: Math.min(...ys), width: Math.max(...xs) - Math.min(...xs), height: Math.max(...ys) - Math.min(...ys) };
}

/** Con dos decimales, como se midió en la propuesta. */
const ratio = (a: string, b: string) => Math.round(contrastRatio(parseHex(a)!, parseHex(b)!) * 100) / 100;

describe("logo de «Sala»", () => {
  for (const [name, svg] of Object.entries(salaBrandFiles())) {
    it(`public/brand/${name} coincide con el generador`, async () => {
      await expect(svg).toMatchFileSnapshot(resolve(__dirname, "../../../public/brand", name));
    });

    it(`${name} pesa poco y no depende de fuentes ni de imágenes`, () => {
      expect(svg.length).toBeLessThan(2048);
      expect(svg).not.toMatch(/<text|<image|font-family|href=/);
    });
  }

  it("la tinta guarda el contraste de la propuesta sobre fondo y panel", () => {
    expect(ratio(SALA_LOGO_INK.dark, SALA_COLOR.dark.background)).toBeGreaterThanOrEqual(15.88);
    expect(ratio(SALA_LOGO_INK.dark, SALA_COLOR.dark.panel)).toBeGreaterThanOrEqual(13.62);
    expect(ratio(SALA_LOGO_INK.light, SALA_COLOR.light.background)).toBeGreaterThanOrEqual(13.59);
    expect(ratio(SALA_LOGO_INK.light, SALA_COLOR.light.panel)).toBeGreaterThanOrEqual(11.64);
    expect(ratio(SALA_LOGO_INK.dark, SALA_ICON_BACKGROUND)).toBeGreaterThanOrEqual(15.88);
  });

  it("SALA_WORD_BOX es la caja de la palabra (la palabra gigante de la portada, En5b)", () => {
    const box = pathBox(SALA_WORD_PATH);
    for (const k of ["x", "y", "width", "height"] as const) expect(Math.abs(box[k] - SALA_WORD_BOX[k])).toBeLessThan(0.06);
  });

  it("el símbolo del maskable cabe en la zona segura (círculo del 80 %)", () => {
    expect((SALA_ICON_SCALE.maskable * Math.SQRT2) / 2).toBeLessThanOrEqual(0.4);
  });
});
