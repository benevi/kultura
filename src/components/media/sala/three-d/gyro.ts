// ============================================================
// KULTURA — El giroscopio de la sala de la ficha (fase 8.5, 3D-3b).
//
// El de la tercera ronda del spike (validado por Víctor en su móvil), sin
// cambios: se recentra en la postura del móvil al empezar y sigue muy
// despacio a la postura (constante de 30 s), zona muerta de 1,5°, giro
// completo a ±12° y, con el móvil apaisado, los ejes intercambiados.
//
// Sin botón (decisión de Víctor, 09-12-2026): automático en táctil donde el
// navegador no pide permiso; en iOS, solo la deriva.
//
// Privacidad (`/privacy`, «Sensor de movimiento»): la inclinación se usa en
// el momento y en el navegador: no se guarda, no se registra (nada de
// `console`, Sentry ni analítica) y no sale de aquí más que convertida en el
// desplazamiento de la imagen. Con movimiento reducido o en pausa, no se lee.
// ============================================================

/** Giro completo (en grados) y zona muerta. */
export const GYRO_RANGE = 12;
export const GYRO_DEAD = 1.5;
/** Constante (ms) con la que el centro sigue a la postura. */
export const GYRO_RECENTER_MS = 30_000;
/** Con giroscopio, más recorrido que con el puntero: ×3 en horizontal y ×2 en vertical. */
export const GYRO_GAIN: [number, number] = [3, 2];

export interface GyroState {
  /** Centro (izquierda-derecha y delante-detrás), en grados; `null` hasta la primera lectura. */
  c0: [number, number] | null;
  t: number;
}

export function gyroState(): GyroState {
  return { c0: null, t: 0 };
}

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const dead = (v: number) => (Math.abs(v) < GYRO_DEAD ? 0 : v - Math.sign(v) * GYRO_DEAD);

/**
 * De una lectura (`beta`, `gamma`) y el ángulo de la pantalla al destino del
 * desplazamiento, entre -1 y 1 en cada eje. Actualiza el centro de `s`.
 * Devuelve `null` si la lectura viene vacía (sin sensor).
 */
export function gyroTarget(
  s: GyroState,
  beta: number | null,
  gamma: number | null,
  screenAngle: number,
  now: number
): [number, number] | null {
  if (beta == null || gamma == null || !Number.isFinite(beta) || !Number.isFinite(gamma)) return null;
  const angle = ((screenAngle % 360) + 360) % 360;
  let lr = gamma, fb = beta;
  if (angle === 90) [lr, fb] = [beta, -gamma];
  else if (angle === 270) [lr, fb] = [-beta, gamma];
  else if (angle === 180) [lr, fb] = [-gamma, -beta];
  if (!s.c0) {
    s.c0 = [lr, fb];
    s.t = now;
  }
  // El centro sigue MUY despacio a la postura: quien cambia de postura acaba
  // con la imagen centrada, pero un giro a propósito no se deshace.
  const k = 1 - Math.exp(-Math.min(1000, Math.max(0, now - s.t)) / GYRO_RECENTER_MS);
  s.t = now;
  s.c0 = [s.c0[0] + (lr - s.c0[0]) * k, s.c0[1] + (fb - s.c0[1]) * k];
  return [clamp(dead(lr - s.c0[0]) / GYRO_RANGE, -1, 1), clamp(dead(fb - s.c0[1]) / GYRO_RANGE, -1, 1)];
}

/**
 * ¿Se puede usar el giroscopio sin preguntar? Solo donde el navegador da la
 * orientación sin permiso (Android, Chrome y similares). Donde existe
 * `DeviceOrientationEvent.requestPermission` (iOS) no se pide nada: sin
 * giroscopio. La pantalla táctil la comprueba el motor.
 */
export function gyroAuto(): boolean {
  if (typeof window === "undefined" || !("DeviceOrientationEvent" in window)) return false;
  const D = (window as Window & { DeviceOrientationEvent?: { requestPermission?: unknown } }).DeviceOrientationEvent;
  return typeof D?.requestPermission !== "function";
}
