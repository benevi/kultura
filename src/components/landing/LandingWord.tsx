import { SALA_WORD_BOX, SALA_WORD_PATH } from "@/lib/brand/sala-logo";

const { x, y, width, height } = SALA_WORD_BOX;

/**
 * La palabra KULTURA del logo D1 (fase 8.5 En5b, [Q4]): el trazado de
 * `sala-logo.ts` sin el bloque, recortado a su caja. Sin fuente: no pesa ni
 * espera a nada. Decorativa (`aria-hidden`): quien la usa pone el texto para
 * el lector. Pinta en `currentColor` y mide lo que diga su CSS (ancho; el alto
 * sale de la proporción del viewBox).
 */
export function LandingWord({ className }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      viewBox={`${x} ${y} ${width} ${height}`}
      fill="currentColor"
      className={className}
      data-landing-word=""
    >
      <path d={SALA_WORD_PATH} />
    </svg>
  );
}
