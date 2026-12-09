// ============================================================
// KULTURA — Cuándo NO se monta el 3D de la sala de la ficha (fase 8.5, 3D-3a)
//
// Con cualquiera de estas, la sala se queda en 2D y no se descarga el motor
// ni los mapas:
//   - movimiento reducido, del sistema o el interruptor de la app
//     (`data-sala-motion="reduce"` en un antepasado): la sala 2D fija;
//   - contraste alto o colores forzados: manda el texto real, sin capa encima;
//   - ahorro de datos (`Save-Data`).
// WebGL y la GPU por software los comprueba el motor.
// ============================================================

/** Las consultas que, si se cumplen, apagan el 3D. */
export const SALA_3D_OFF_QUERIES = [
  "(prefers-reduced-motion: reduce)",
  "(prefers-contrast: more)",
  "(forced-colors: active)",
] as const;

/** ¿Hay un antepasado con el interruptor de movimiento reducido de la app? */
export function appReducedMotion(el: Element | null): boolean {
  return Boolean(el?.closest('[data-sala-motion="reduce"]'));
}

/** Por qué no se monta el 3D aquí, o `null` si se puede. */
export function sala3dBlocked(el: Element | null): string | null {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return "navegador";
  if (appReducedMotion(el)) return "movimiento reducido";
  for (const q of SALA_3D_OFF_QUERIES) if (window.matchMedia(q).matches) return q;
  const conn = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
  if (conn?.saveData) return "ahorro de datos";
  return null;
}
