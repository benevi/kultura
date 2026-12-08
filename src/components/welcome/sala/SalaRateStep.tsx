'use client'

import type { ReactNode, RefObject } from 'react'
import { useTranslations, type AbstractIntlMessages } from 'next-intl'
import { SalaButton } from '@/components/sala/SalaButton'
import { SalaNotice } from '@/components/sala/SalaNotice'
import { SalaToggleButton } from '@/components/sala/SalaToggleButton'
import { SalaWorkList } from '@/components/sala/SalaWorkList'
import { EN_ESPERA } from '@/components/auth/sala/en-espera'
import { WELCOME_FORMATS } from '@/app/[locale]/welcome/FormatChips'
import type { StarterRatings } from '@/app/[locale]/welcome/useStarterRatings'
import { STARTER_MIN_RATINGS, type StarterTitle } from '@/lib/recommendations/starter-titles'
import type { MediaType } from '@/types/media'
import { SalaRateTile } from './SalaRateTile'
import { SalaWelcomeImport } from './SalaWelcomeImport'

interface SalaRateStepProps {
  headingRef: RefObject<HTMLHeadingElement | null>
  /** El progreso, que describe el `h1`. */
  describedBy?: string
  locale: 'es' | 'en'
  isFirstStep: boolean
  /** Sin paso de formatos (puntuar primero): los formatos van aquí como filtro. */
  showFormatFilter: boolean
  formats: MediaType[]
  onFormatsChange: (next: MediaType[]) => void
  titles: StarterTitle[]
  ratings: StarterRatings
  importMessages: AbstractIntlMessages | null
  userId: string | null
  /** Fallo al terminar (se saltó desde aquí): encima de los botones. */
  finishNotice?: ReactNode
  onBack: () => void
  onNext: () => void
}

/** La rejilla: 2, 3 y 5 columnas. */
const REJILLA = 'grid grid-cols-2 gap-x-3 gap-y-8 sm:grid-cols-3 sm:gap-x-4 lg:grid-cols-5'

/**
 * Paso «puntuar» en «Sala» (En4): títulos conocidos con sus estrellas, en la
 * rejilla de obras de «Sala». El contador es un `status`; los formatos, un
 * filtro con los botones de Descubrir; «¿Vienes de otra app?» va después de
 * las obras. La lógica es la de hoy (`useStarterRatings`).
 */
export function SalaRateStep({
  headingRef,
  describedBy,
  locale,
  isFirstStep,
  showFormatFilter,
  formats,
  onFormatsChange,
  titles,
  ratings,
  importMessages,
  userId,
  finishNotice = null,
  onBack,
  onNext,
}: SalaRateStepProps) {
  const t = useTranslations('onboarding')
  const { scores, rateError, ratedCount, setImportedCount, rate, flushRatings } = ratings
  const ready = ratedCount >= STARTER_MIN_RATINGS

  async function next() {
    await flushRatings()
    onNext()
  }

  return (
    <section aria-labelledby="welcome-heading" data-sala-welcome-step="rate" className="flex flex-col gap-8">
      <div>
        {/* A13: «Ya estás dentro» en el primer paso, sea cual sea. */}
        {isFirstStep ? <p className="mb-2 sala-type-label text-sala-ink-secondary">{t('welcomeBadge')}</p> : null}
        <h1 id="welcome-heading" ref={headingRef} tabIndex={-1} aria-describedby={describedBy} className="sala-type-heading outline-none [overflow-wrap:anywhere]">
          {t('rateTitle')}
        </h1>
        <p className="mt-3 max-w-prose sala-type-text text-sala-ink-secondary">{t('rateBody', { min: STARTER_MIN_RATINGS })}</p>
        <p role="status" data-sala-rate-count={ratedCount} className="mt-4 sala-type-label">
          {ready ? t('rateReady', { count: ratedCount }) : t('rateProgress', { count: ratedCount, min: STARTER_MIN_RATINGS })}
        </p>
      </div>

      {rateError ? <SalaNotice tone="error">{rateError}</SalaNotice> : null}

      {/* Sin paso de formatos (puntuar primero): aquí, como filtro opcional. */}
      {showFormatFilter ? (
        <div role="group" aria-labelledby="welcome-format-filter">
          <p id="welcome-format-filter" className="sala-type-label">
            {t('formatsTitle')}
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            {WELCOME_FORMATS.map(({ type, icon: Icon }) => {
              const active = formats.includes(type)
              return (
                <SalaToggleButton
                  key={type}
                  pressed={active}
                  icon={<Icon />}
                  onClick={() => onFormatsChange(active ? formats.filter((f) => f !== type) : [...formats, type])}
                >
                  {t(`formats.${type}`)}
                </SalaToggleButton>
              )
            })}
          </div>
        </div>
      ) : null}

      <SalaWorkList aria-labelledby="welcome-heading" loadingLabel="" className={REJILLA}>
        {titles.map((title, i) => (
          <SalaRateTile
            key={title.id}
            title={title}
            locale={locale}
            score={scores[title.id] ?? 0}
            priority={i < 5}
            onRate={(score) => rate(title, score)}
            formatLabel={t(`formats.${title.type}`)}
          />
        ))}
      </SalaWorkList>

      {/* F-26: después de las obras; quien viene de otra app se trae su historial. */}
      <SalaWelcomeImport locale={locale} messages={importMessages} userId={userId} onFinished={setImportedCount} />

      {finishNotice}

      <div className={isFirstStep ? 'flex flex-col-reverse gap-3 sm:flex-row sm:justify-end' : 'flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between'}>
        {!isFirstStep ? (
          <SalaButton variant="secondary" onClick={onBack}>
            {t('back')}
          </SalaButton>
        ) : null}
        <div className="flex flex-col-reverse gap-3 sm:flex-row sm:items-center">
          {!ready ? (
            <SalaButton variant="secondary" onClick={next}>
              {t('skipStep')}
            </SalaButton>
          ) : null}
          {/* A16: sin las notas, `aria-disabled` y no `disabled`: conserva el
              foco y dice por qué con su descripción. */}
          <SalaButton
            className={ready ? undefined : EN_ESPERA}
            aria-disabled={!ready || undefined}
            aria-describedby={ready ? undefined : 'rate-min-hint'}
            onClick={ready ? next : undefined}
          >
            {/* A13: tras puntuar van siempre las recomendaciones. */}
            {t('toRecommendations')}
          </SalaButton>
        </div>
      </div>
      {!ready ? (
        <p id="rate-min-hint" className="sr-only">
          {t('rateMinHint', { min: STARTER_MIN_RATINGS })}
        </p>
      ) : null}
    </section>
  )
}
