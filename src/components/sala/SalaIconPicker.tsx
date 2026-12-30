'use client'

import * as React from 'react'
import { cn } from '@/lib/utils/index'
import { AVATAR_ICONS, AVATAR_ICON_KEYS } from '@/components/icons/avatars'

/**
 * Selector de personaje de «Sala» (fase 8.5 G1). Sale de Ajustes › Perfil
 * (`SalaProfileSection`, A1) para usarlo también al crear un grupo; en Ajustes
 * el HTML es el mismo que antes.
 *
 * - Un `fieldset` con su `legend` y radios nativos (una parada de Tab,
 *   flechas, Espacio), un cuadro de 48 px por opción con borde de tinta y una
 *   marca en el elegido: el color no es lo único que lo dice (WCAG 1.4.1).
 *   Con colores forzados, el radio del sistema.
 * - La primera opción es «sin personaje» (`value` `null`), con «Aa».
 * - El dibujo es adorno: cada opción se nombra con su texto (`iconLabel`).
 *
 * Ningún texto sale de aquí.
 */

/** El valor de «sin personaje» en el grupo de radios. */
const NONE = '__none__'

/** El cuadro de cada opción: 48 px, borde de tinta, foco de «Sala». */
export const SALA_CHOICE_BOX = cn(
  'peer relative m-0 h-12 w-12 shrink-0 cursor-pointer appearance-none border-2 border-sala-ink',
  'focus-visible:sala-focus forced-colors:appearance-auto'
)

export function SalaChoiceCheck() {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="square" className="h-6 w-6" aria-hidden="true">
      <path d="M4 10.5l4 4 8-9" />
    </svg>
  )
}

/** La marca del elegido, encima del cuadro: en un fondo de tinta para que se vea sobre cualquier color. */
export const SALA_CHOICE_MARK = cn(
  'pointer-events-none absolute inset-0 hidden items-center justify-center peer-checked:flex forced-colors:!hidden',
  '[&>span]:flex [&>span]:h-8 [&>span]:w-8 [&>span]:items-center [&>span]:justify-center',
  '[&>span]:bg-sala-ink [&>span]:text-sala-background'
)

/**
 * La marca del personaje elegido, en la esquina de abajo a la derecha (el
 * chaflán va a la izquierda): centrada tapaba la cara.
 */
const CORNER_MARK = cn(
  'pointer-events-none absolute -bottom-1 -right-1 hidden h-5 w-5 items-center justify-center peer-checked:flex forced-colors:!hidden',
  'bg-sala-ink text-sala-background [&>svg]:h-4 [&>svg]:w-4'
)

export interface SalaIconPickerProps {
  /** El rótulo del grupo de radios (`legend`). */
  legend: string
  /** `name` de los radios: único en la página. */
  name: string
  /** El personaje elegido; `null`, ninguno. */
  value: string | null
  onChange: (value: string | null) => void
  /** Nombre de «sin personaje». */
  noneLabel: string
  /** Nombre de cada personaje, por su clave. */
  iconLabel: (key: string) => string
  /** Ayuda bajo el rótulo («Opcional…»): describe el grupo. */
  hint?: string
  className?: string
}

export function SalaIconPicker({ legend, name, value, onChange, noneLabel, iconLabel, hint, className }: SalaIconPickerProps) {
  const current = value ?? NONE
  const hintId = React.useId()
  return (
    <fieldset className={cn('m-0 min-w-0 border-0 p-0', className)} aria-describedby={hint ? hintId : undefined}>
      <legend className={cn('p-0 sala-type-label', hint ? 'mb-1' : 'mb-3')}>{legend}</legend>
      {hint ? (
        <p id={hintId} className="mb-3 sala-type-small text-sala-ink-secondary">
          {hint}
        </p>
      ) : null}
      <div className="flex flex-wrap gap-2">
        {[NONE, ...AVATAR_ICON_KEYS].map((key) => {
          const Icon = key === NONE ? null : AVATAR_ICONS[key]
          const label = key === NONE ? noneLabel : iconLabel(key)
          return (
            <label key={key} className="relative inline-flex" title={label}>
              <input
                type="radio"
                name={name}
                value={key}
                checked={current === key}
                onChange={() => onChange(key === NONE ? null : key)}
                className={cn(SALA_CHOICE_BOX, 'bg-sala-panel')}
              />
              <span aria-hidden="true" className="pointer-events-none absolute inset-0 flex items-center justify-center p-0.5">
                {Icon ? <Icon className="h-10 w-10" /> : <span className="sala-type-label">Aa</span>}
              </span>
              <span className={CORNER_MARK}>
                <SalaChoiceCheck />
              </span>
              <span className="sr-only">{label}</span>
            </label>
          )
        })}
      </div>
    </fieldset>
  )
}
