'use client'

import { useTranslations } from 'next-intl'
import { SalaPoster } from '@/components/sala/SalaPoster'
import type { StarterTitle } from '@/lib/recommendations/starter-titles'
import { SalaRateStars } from './SalaRateStars'

interface SalaRateTileProps {
  title: StarterTitle
  locale: 'es' | 'en'
  score: number
  priority: boolean
  /** El formato en palabras («Cine»). */
  formatLabel: string
  onRate: (score: number) => void
}

/** Lo que mide el póster en cada rejilla (2, 3 o 5 columnas). */
const SIZES = '(min-width: 1024px) 12rem, (min-width: 640px) 30vw, 45vw'

/**
 * Tarjeta para puntuar en «Sala» (En4): póster 2:3 (`SalaPoster`, que nunca
 * queda roto: sin portada, el campo de color con el título), título, formato
 * en palabras y año, y las estrellas. La nota puesta se ve como texto
 * («★ 4») sobre la franja, sin pegatina ni color de acento; para el lector ya
 * la dice el grupo de estrellas.
 */
export function SalaRateTile({ title, locale, score, priority, formatLabel, onRate }: SalaRateTileProps) {
  const t = useTranslations('onboarding')
  const name = title.title[locale]
  return (
    <div data-sala-rate-tile={title.id} className="flex flex-col">
      <div className="relative">
        <SalaPoster src={title.poster} alt="" title={name} format={title.type} ratio="2/3" sizes={SIZES} priority={priority} />
        {score > 0 ? (
          <span aria-hidden="true" data-sala-rate-score="" className="absolute left-0 top-0 bg-sala-band px-2 py-1 text-sala-band-ink sala-type-label">
            ★ {score}
          </span>
        ) : null}
      </div>
      <p className="mt-3 line-clamp-2 sala-type-label [overflow-wrap:anywhere]">{name}</p>
      <p className="sala-type-small text-sala-ink-secondary">
        {formatLabel}
        {title.year ? ` · ${title.year}` : ''}
      </p>
      <div className="mt-1">
        <SalaRateStars value={score} onChange={onRate} label={t('rateLabel', { title: name })} />
      </div>
    </div>
  )
}
