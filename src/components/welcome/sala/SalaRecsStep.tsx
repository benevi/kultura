'use client'

import type { ReactNode, RefObject } from 'react'
import { useTranslations } from 'next-intl'
import { SalaButton } from '@/components/sala/SalaButton'
import { SalaHomeForYou } from '@/components/home/sala/SalaHomeForYou'
import type { StarterRatings } from '@/app/[locale]/welcome/useStarterRatings'
import { STARTER_MIN_RATINGS } from '@/lib/recommendations/starter-titles'

interface SalaRecsStepProps {
  headingRef: RefObject<HTMLHeadingElement | null>
  /** El progreso, que describe el `h1`. */
  describedBy?: string
  ratings: StarterRatings
  /** Último paso: su botón termina. Si no (puntuar primero), sigue al nombre. */
  isLast: boolean
  finishing: boolean
  /** Aviso de fallo al terminar: junto al botón que lo provoca. */
  finishNotice?: ReactNode
  onBack: () => void
  onNext: () => void
  onFinish: () => void
}

/**
 * Paso «recomendaciones» en «Sala» (En4): el «Para ti» de Inicio en «Sala»
 * (I2b), con su botón (nada se pide al llegar, D-06), y terminar o seguir.
 */
export function SalaRecsStep({ headingRef, describedBy, ratings, isLast, finishing, finishNotice = null, onBack, onNext, onFinish }: SalaRecsStepProps) {
  const t = useTranslations('onboarding')
  const tAuth = useTranslations('auth')
  const { ratedCount } = ratings
  return (
    <section aria-labelledby="welcome-heading" data-sala-welcome-step="recs" className="flex flex-col gap-8">
      <div>
        <h1 id="welcome-heading" ref={headingRef} tabIndex={-1} aria-describedby={describedBy} className="sala-type-heading outline-none [overflow-wrap:anywhere]">
          {t('recsTitle')}
        </h1>
        <p className="mt-3 max-w-prose sala-type-text text-sala-ink-secondary">
          {ratedCount >= STARTER_MIN_RATINGS ? t('recsBody') : ratedCount > 0 ? t('recsBodyFew') : t('recsBodyNoRatings')}
        </p>
      </div>

      <SalaHomeForYou />

      {finishNotice}

      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between">
        <SalaButton variant="secondary" onClick={onBack}>
          {t('back')}
        </SalaButton>
        {isLast ? (
          <SalaButton loading={finishing} loadingLabel={tAuth('saving')} onClick={onFinish}>
            {t('finish')}
          </SalaButton>
        ) : (
          <SalaButton onClick={onNext}>{t('continue')}</SalaButton>
        )}
      </div>
    </section>
  )
}
