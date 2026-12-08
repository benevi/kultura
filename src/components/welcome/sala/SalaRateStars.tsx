'use client'

import { useRef } from 'react'
import { useTranslations } from 'next-intl'
import { cn } from '@/lib/utils/index'

interface SalaRateStarsProps {
  /** 0 = sin nota. */
  value: number
  onChange: (value: number) => void
  /** Nombre del grupo para el lector («Tu nota para Origen»). */
  label: string
}

/**
 * Las cinco estrellas de la bienvenida en «Sala» (En4): un grupo de radios con
 * una sola parada de Tab por título (diez títulos seguidos serían 50 Tab con
 * botones sueltos). Flechas, Inicio y Fin cambian la nota y su `aria-checked`;
 * sin nota, la primera flecha pone una estrella (A39). Lo mismo que `RateStars`,
 * con el aspecto de «Sala»: trazo de tinta, sin color de acento, foco de «Sala».
 * Cada estrella mide 26 × 44 px (≥ 24 px, WCAG 2.5.8): las cinco caben en una
 * columna de las dos que hay a 320 px.
 */
export function SalaRateStars({ value, onChange, label }: SalaRateStarsProps) {
  const t = useTranslations('onboarding')
  const refs = useRef<Array<HTMLButtonElement | null>>([])
  const focusable = value > 0 ? value : 1

  function move(next: number) {
    const clamped = Math.min(5, Math.max(1, next))
    onChange(clamped)
    refs.current[clamped - 1]?.focus()
  }

  return (
    <div role="radiogroup" aria-label={label} data-sala-rate-stars="" className="flex items-center">
      {[1, 2, 3, 4, 5].map((star) => {
        const filled = star <= value
        return (
          <button
            key={star}
            ref={(el) => {
              refs.current[star - 1] = el
            }}
            type="button"
            role="radio"
            aria-checked={star === value}
            aria-label={t('stars', { count: star })}
            tabIndex={star === focusable ? 0 : -1}
            onClick={() => onChange(star)}
            onKeyDown={(e) => {
              if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
                e.preventDefault()
                move(value === 0 ? 1 : star + 1)
              } else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
                e.preventDefault()
                // Sin nota, bajar no pone una: explorar con flechas no debe guardar nada.
                if (value > 0) move(star - 1)
              } else if (e.key === 'Home') {
                e.preventDefault()
                move(1)
              } else if (e.key === 'End') {
                e.preventDefault()
                move(5)
              }
            }}
            className={cn(
              'flex h-11 w-[26px] shrink-0 items-center justify-center text-sala-ink',
              'cursor-pointer touch-manipulation [-webkit-tap-highlight-color:transparent] sala-focused:sala-focus',
              '[&>svg]:sala-hover:scale-110 [&>svg]:transition-transform [&>svg]:duration-sala-fast motion-reduce:[&>svg]:transition-none'
            )}
          >
            <svg
              viewBox="0 0 24 24"
              fill={filled ? 'currentColor' : 'none'}
              stroke="currentColor"
              strokeWidth={2}
              strokeLinejoin="miter"
              aria-hidden="true"
              className={cn('h-5 w-5', !filled && 'text-sala-ink-secondary')}
            >
              <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
            </svg>
          </button>
        )
      })}
    </div>
  )
}
