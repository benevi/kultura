// ============================================================
// KULTURA — Las letras del rótulo de la sala, pintadas en un lienzo 2D para
// el motor 3D de la ficha (fase 8.5, 3D-3a; portado del prototipo P-3D).
//
// Cada carácter se pinta donde el navegador lo ha colocado en el rótulo real
// (`Range.getClientRects`), con la misma fuente. El lienzo 2D no admite la
// anchura de una fuente variable con un porcentaje (`font-stretch: 87.5%`),
// así que Anybody se registra otra vez como una cara con esa anchura fija.
// Si no se consigue la fuente real, la máscara sale «no exacta» y el motor no
// se monta: queda la sala 2D (riesgo 6 del spike, solo medido en Chromium).
// ============================================================

export interface TitleMask {
  canvas: HTMLCanvasElement;
  /** RGBA del lienzo (solo se mira el alfa). */
  a: Uint8ClampedArray;
  w: number;
  h: number;
  /** Fila (px de la máscara) donde empieza cada línea. */
  lines: number[];
  /** Caja de cada carácter (px de la máscara): x, y, ancho, alto. */
  chars: [number, number, number, number][];
  /** Pintada con la fuente real (si no, son cajas y no vale para el lienzo). */
  exact: boolean;
  /** Otro lienzo igual, solo con las letras marcadas (mismo orden que `chars`). */
  subset(ok: boolean[]): HTMLCanvasElement;
}

const STRETCH: Record<string, number> = {
  "ultra-condensed": 50,
  "extra-condensed": 62.5,
  condensed: 75,
  "semi-condensed": 87.5,
  normal: 100,
  "semi-expanded": 112.5,
  expanded: 125,
  "extra-expanded": 150,
  "ultra-expanded": 200,
};

/** `font-stretch` calculado → porcentaje (`87.5%`, `condensed`…). */
export function stretchPercent(value: string): number {
  const v = value.trim().toLowerCase();
  if (v in STRETCH) return STRETCH[v];
  const n = parseFloat(v);
  return Number.isFinite(n) && n > 0 ? n : 100;
}

const unquote = (v: string) => v.trim().replace(/^["']|["']$/g, "");

/**
 * Las familias que tienen que estar cargadas para pintar las letras: todas
 * menos las de respaldo (`Anybody Fallback`). Esas son `local()` de Arial,
 * Roboto…: en un Android que no las tiene, `document.fonts.load` falla y
 * `check` da `false` aunque la fuente real esté cargada, y no había 3D.
 */
export function requiredFamilies(fontFamily: string): string {
  return fontFamily
    .split(",")
    .map((f) => f.trim())
    .filter((f) => f && !/ Fallback$/.test(unquote(f)))
    .join(", ");
}

const faces = new Map<string, Promise<string | null>>();

/** Una cara de la familia con la anchura fija `pct`, registrada una vez. Su nombre, o `null`. */
function fixedStretchFamily(family: string, pct: number): Promise<string | null> {
  if (typeof FontFace === "undefined" || !document.fonts) return Promise.resolve(null);
  const name = `kultura-sala3d-${family.replace(/\W+/g, "-")}-${String(pct).replace(".", "_")}`;
  let p = faces.get(name);
  if (!p) {
    p = (async () => {
      let n = 0;
      for (const sheet of Array.from(document.styleSheets)) {
        let rules: CSSRuleList;
        try {
          rules = sheet.cssRules;
        } catch {
          continue; // hoja de otro origen
        }
        for (const rule of Array.from(rules)) {
          if (!(rule instanceof CSSFontFaceRule)) continue;
          const st = rule.style;
          if (unquote(st.getPropertyValue("font-family")) !== family) continue;
          const base = sheet.href || location.href;
          const src = st
            .getPropertyValue("src")
            .replace(/url\((["']?)([^"')]+)\1\)/g, (_m, _q, u: string) => `url("${new URL(u, base).href}")`);
          if (!src) continue;
          document.fonts.add(
            new FontFace(name, src, {
              weight: st.getPropertyValue("font-weight") || "normal",
              style: st.getPropertyValue("font-style") || "normal",
              stretch: `${pct}%`,
              unicodeRange: st.getPropertyValue("unicode-range") || "U+0-10FFFF",
              variationSettings: `"wdth" ${pct}`,
            } as FontFaceDescriptors),
          );
          n++;
        }
      }
      return n ? name : null;
    })().catch(() => null);
    faces.set(name, p);
  }
  return p;
}

function canvas2d(w: number, h: number) {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(w));
  canvas.height = Math.max(1, Math.round(h));
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  return ctx ? { canvas, ctx } : null;
}

/** Los nodos de texto visibles del rótulo (los `<br>` ocultos no cuentan). */
function textNodes(root: HTMLElement): Text[] {
  const out: Text[] = [];
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) if ((n as Text).data) out.push(n as Text);
  return out;
}

/** Letras del rótulo `text` a escala `k` (px de lienzo por px CSS), con origen en su esquina. */
export async function titleMask(text: HTMLElement, k: number): Promise<TitleMask | null> {
  const cs = getComputedStyle(text);
  const family = unquote(cs.fontFamily.split(",")[0] ?? "");
  const pct = stretchPercent(cs.fontStretch);
  const fam = family ? await fixedStretchFamily(family, pct) : null;
  const fs = parseFloat(cs.fontSize);
  const font = (size: number) => `${cs.fontStyle} ${cs.fontWeight} ${size}px "${fam ?? family}", ${cs.fontFamily}`;
  const needed = `${cs.fontStyle} ${cs.fontWeight} 40px "${fam ?? family}", ${requiredFamilies(cs.fontFamily)}`;
  const nodes = textNodes(text);
  const all = nodes.map((n) => n.data).join("");
  if (fam) await document.fonts.load(needed, all).catch(() => undefined);
  const t = text.getBoundingClientRect();
  const c = canvas2d(t.width * k, t.height * k);
  if (!c || !fs || !nodes.length) return null;
  const { ctx } = c;
  ctx.font = font(fs * k);
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = "#000";
  const asc = ctx.measureText("Hg").fontBoundingBoxAscent;
  const exact = Boolean(fam && Number.isFinite(asc) && document.fonts.check(needed, all));
  const range = document.createRange();
  const lines: number[] = [];
  const chars: [number, number, number, number][] = [];
  const ops: ((c2: CanvasRenderingContext2D) => void)[] = [];
  for (const node of nodes) {
    const data = node.data;
    for (let i = 0; i < data.length; ) {
      const ch = String.fromCodePoint(data.codePointAt(i) ?? 32);
      if (ch.trim()) {
        range.setStart(node, i);
        range.setEnd(node, i + ch.length);
        const r = range.getClientRects()[0];
        if (r && r.width) {
          const y = Math.round((r.top - t.top) * k);
          if (!lines.some((l) => Math.abs(l - y) < 3)) lines.push(y);
          chars.push([Math.floor((r.left - t.left) * k), y, Math.ceil(r.width * k), Math.ceil(r.height * k)]);
          const x = (r.left - t.left) * k, yy = (r.top - t.top) * k, rw = r.width * k, rh = r.height * k;
          const op = exact
            ? (c2: CanvasRenderingContext2D) => c2.fillText(ch, x, yy + asc)
            : (c2: CanvasRenderingContext2D) => c2.fillRect(x, yy, rw, rh);
          ops.push(op);
          op(ctx);
        }
      }
      i += ch.length;
    }
  }
  lines.sort((x, y) => x - y);
  return {
    canvas: c.canvas,
    a: ctx.getImageData(0, 0, c.canvas.width, c.canvas.height).data,
    w: c.canvas.width,
    h: c.canvas.height,
    lines,
    chars,
    exact,
    subset(ok) {
      const s = canvas2d(c.canvas.width, c.canvas.height);
      if (!s) return c.canvas;
      s.ctx.font = ctx.font;
      s.ctx.textBaseline = "alphabetic";
      s.ctx.fillStyle = "#000";
      ops.forEach((op, i) => ok[i] && op(s.ctx));
      return s.canvas;
    },
  };
}
