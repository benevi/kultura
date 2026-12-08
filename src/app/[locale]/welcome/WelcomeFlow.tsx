'use client'

import { useTranslations } from 'next-intl'
import { Logo } from '@/components/layout/Logo'
import { KButton } from '@/components/ui/KButton'
import { AuthError } from '../login/AuthError'
import { FormatsStep } from './FormatsStep'
import { NameStep } from './NameStep'
import { RateStep } from './RateStep'
import { RecsStep } from './RecsStep'
import { WelcomeProgress } from './WelcomeProgress'
import { useWelcomeFlow, type WelcomeFlowProps } from './useWelcomeFlow'

export type { WelcomeFlowProps }

/**
 * La bienvenida de hoy. Con SALA_ENTRADA, `page.tsx` pinta en su lugar
 * `SalaWelcomeFlow` (En3), con la misma lógica (`useWelcomeFlow`).
 */
export function WelcomeFlow(props: WelcomeFlowProps) {
  const { locale, suggestChange, termsOnly = false, importMessages = null, userId = null } = props
  const t = useTranslations('onboarding')
  const {
    steps,
    step,
    stepIndex,
    isFirstStep,
    isLastStep,
    nameLast,
    goNext,
    goBack,
    headingRef,
    nameForm,
    formats,
    setFormats,
    titles,
    ratings,
    finishing,
    finishFailed,
    finishNoticeRef,
    finish,
    continueAnyway,
    signOut,
    signingOut,
    signOutFailed,
    showSkip,
  } = useWelcomeFlow(props)

  // A12: el aviso va junto al botón que termina (en el paso que lo tiene);
  // si se saltó desde otro paso, también ahí, encima de sus botones.
  const finishNotice = finishFailed ? (
    <div ref={finishNoticeRef}>
      <AuthError
        action={
          <KButton type="button" variant="secondary" size="md" onClick={continueAnyway} className="mt-3">
            {t('finishAnyway')}
          </KButton>
        }
      >
        {t('finishError')}
      </AuthError>
    </div>
  ) : null

  return (
    <main className="flex-1 bg-surface-base py-6 md:py-10">
      <div className="page-grid flex flex-col gap-8">
        <header className="flex items-center justify-between gap-4">
          <Logo size={28} />
          {/* Saltar todo: nadie se queda atrapado en el onboarding. Con solo la
              casilla (En0a) no hay nada que saltar: la salida es cerrar sesión. */}
          {showSkip && (
            <button
              type="button"
              onClick={finish}
              // A16: `aria-disabled` y no `disabled`: el foco no cae a `body`.
              aria-disabled={finishing || undefined}
              className="min-h-[44px] rounded-pill px-3 font-body text-meta font-bold text-text-tertiary underline-offset-4 transition-colors hover:text-text-primary hover:underline aria-disabled:cursor-wait aria-disabled:opacity-40 aria-disabled:hover:text-text-tertiary aria-disabled:hover:no-underline"
            >
              {t('skipAll')}
            </button>
          )}
        </header>

        {!termsOnly && <WelcomeProgress steps={steps} current={stepIndex} />}

        {step === 'name' && (
          <NameStep form={nameForm} headingRef={headingRef} isFirstStep={isFirstStep} isLast={nameLast} finishing={finishing} finishNotice={finishNotice} suggestChange={suggestChange} onBack={goBack} termsOnly={termsOnly} onSignOut={signOut} signingOut={signingOut} signOutFailed={signOutFailed} />
        )}

        {/* Desde formatos o puntuar (sin botón de terminar), el aviso va arriba del paso. */}
        {(step === 'formats' || step === 'rate') && finishNotice}

        {step === 'formats' && (
          <FormatsStep headingRef={headingRef} formats={formats} onFormatsChange={setFormats} onBack={goBack} onNext={goNext} />
        )}

        {step === 'rate' && (
          <RateStep
            headingRef={headingRef}
            locale={locale}
            isFirstStep={isFirstStep}
            showFormatFilter={!steps.includes('formats')}
            formats={formats}
            onFormatsChange={setFormats}
            titles={titles}
            ratings={ratings}
            importMessages={importMessages}
            userId={userId}
            onBack={goBack}
            onNext={goNext}
          />
        )}

        {step === 'recs' && (
          <RecsStep headingRef={headingRef} ratings={ratings} isLast={isLastStep} finishing={finishing} finishNotice={finishNotice} onBack={goBack} onNext={goNext} onFinish={finish} />
        )}
      </div>
    </main>
  )
}
