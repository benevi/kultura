// ============================================================
// KULTURA — Botón «en espera» de la entrada en «Sala» (En1, En3), sin 'use client'.
// ============================================================

import { cn } from '@/lib/utils/index'
import { DESHABILITADO } from '@/components/sala/sala-button-classes'

/**
 * Un botón que no se puede usar ahora pero conserva el foco (`aria-disabled`,
 * A16): el aspecto del deshabilitado de «Sala» también al pasar el puntero y
 * al pulsar, que `SalaButton` solo quita con `disabled`.
 */
export const EN_ESPERA = cn(
  DESHABILITADO,
  'sala-hover:border-sala-border sala-hover:bg-transparent sala-hover:text-sala-ink-disabled',
  'sala-pressed:border-sala-border sala-pressed:bg-transparent sala-pressed:text-sala-ink-disabled',
  '[&>span:first-child]:sala-pressed:scale-100'
)
