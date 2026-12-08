'use client'

import type { ReactNode, RefObject } from 'react'
import { useTranslations } from 'next-intl'
import { SalaButton } from '@/components/sala/SalaButton'
import { SalaToggleButton } from '@/components/sala/SalaToggleButton'
import { WELCOME_FORMATS } from '@/app/[locale]/welcome/FormatChips'
import type { MediaType } from '@/types/media'

interface SalaFormatsStepProps {
  headingRef: RefObject<HTMLHeadingElement | null>
  /** El progreso, que describe el `h1`. */
  describedBy?: string
  formats: MediaType[]
  onFormatsChange: (next: MediaType[]) => void
  /** Fallo al terminar (se saltó desde aquí): encima de los botones. */
  finishNotice?: ReactNode
  onBack: () => void
  onNext: () => void
}

/**
 * Paso «formatos» en «Sala» (En3): los botones de formato de Descubrir (D1),
 * con su icono y, encendidos, la marca. Sin tarjeta.
 */
export function SalaFormatsStep({ headingRef, describedBy, formats, onFormatsChange, finishNotice = null, onBack, onNext }: SalaFormatsStepProps) {
  const t = useTranslations('onboarding')
  return (
    <section aria-labelledby="welcome-heading" data-sala-welcome-step="formats" className="w-full max-w-2xl">
      <h1 id="welcome-heading" ref={headingRef} tabIndex={-1} aria-describedby={describedBy} className="sala-type-heading outline-none [overflow-wrap:anywhere]">
        {t('formatsTitle')}
      </h1>
      <p className="mt-3 sala-type-text text-sala-ink-secondary">{t('formatsBody')}</p>

      <div role="group" aria-labelledby="welcome-heading" className="mt-8 flex flex-wrap gap-2">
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

      {finishNotice ? <div className="mt-8">{finishNotice}</div> : null}

      <div className="mt-10 flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between">
        <SalaButton variant="secondary" onClick={onBack}>
          {t('back')}
        </SalaButton>
        <SalaButton onClick={onNext}>{formats.length === 0 ? t('continueAll') : t('continue')}</SalaButton>
      </div>
    </section>
  )
}
