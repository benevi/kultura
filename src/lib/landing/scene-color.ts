// ============================================================
// KULTURA — Color del botón de la escena (A5, WCAG 1.4.3)
//
// «Crear cuenta» toma el color de la escena. La tinta (casi negro o casi
// blanco) se elige por CONTRASTE, no por luminosidad, y si ninguna llega a
// 4,5:1 se oscurece (o aclara) el fondo lo justo hasta que la mejor llegue.
// Lo usan el HTML del servidor (primera escena, mini-landings) y el motor al
// cambiar de escena; es puro y no depende del DOM.
// ============================================================

export const INK_DARK = "#0a0a0a";
export const INK_LIGHT = "#f2f2f0";
/** Respaldo si el color de la escena no es `#rrggbb`. */
export const SCENE_FALLBACK = "#eb793a";
/** WCAG 1.4.3, texto normal. */
export const MIN_CONTRAST = 4.5;
/**
 * Pasos (de un 2 %) que se puede aclarar el fondo para quedarse con la tinta
 * oscura: así el botón no cambia de tinta al pasar de una escena a otra por un
 * ajuste pequeño (dirección de arte). Más allá, la tinta clara.
 */
const PREFER_DARK_MAX_STEPS = 5;

const HEX = /^#[0-9a-f]{6}$/i;

function rgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function toHex([r, g, b]: [number, number, number]): string {
  return `#${[r, g, b].map((v) => Math.round(v).toString(16).padStart(2, "0")).join("")}`;
}

/** Luminancia relativa (WCAG 2.x). */
export function luminance(hex: string): number {
  const lin = (c: number) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  const [r, g, b] = rgb(hex).map((v) => lin(v / 255));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Contraste entre dos colores `#rrggbb` (1 a 21). */
export function contrast(a: string, b: string): number {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}

/** La tinta que más contrasta con `bg`. */
export function bestInk(bg: string): string {
  return contrast(bg, INK_DARK) >= contrast(bg, INK_LIGHT) ? INK_DARK : INK_LIGHT;
}

/**
 * Fondo y tinta del botón para el color de una escena, con contraste ≥ 4,5:1.
 * Si ninguna tinta llega con el color tal cual, lo mezcla hacia el blanco
 * (tinta oscura) si basta con un 10 % como mucho; si no, hacia el negro (tinta
 * clara) o el blanco, lo que pida menos cambio, en pasos de un 2 %.
 */
export function sceneColors(accent: string): { bg: string; ink: string } {
  const base = HEX.test(accent) ? accent.toLowerCase() : SCENE_FALLBACK;
  const ink = bestInk(base);
  if (contrast(base, ink) >= MIN_CONTRAST) return { bg: base, ink };
  const from = rgb(base);
  const tries = (target: number, withInk: string) => {
    for (let k = 1; k <= 50; k++) {
      const t = k / 50;
      const c = toHex(from.map((v) => v + (target - v) * t) as [number, number, number]);
      if (contrast(c, withInk) >= MIN_CONTRAST) return { bg: c, ink: withInk, steps: k };
    }
    return { bg: target === 0 ? "#000000" : "#ffffff", ink: withInk, steps: 51 };
  };
  const darker = tries(0, INK_LIGHT);
  const lighter = tries(255, INK_DARK);
  const pick =
    lighter.steps <= PREFER_DARK_MAX_STEPS ? lighter : darker.steps <= lighter.steps ? darker : lighter;
  return { bg: pick.bg, ink: pick.ink };
}
