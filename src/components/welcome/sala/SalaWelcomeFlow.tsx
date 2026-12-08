'use client'

// ============================================================
// KULTURA — La bienvenida en «Sala» (fase 8.5 En3, bandera SALA_ENTRADA)
//
// La misma lógica que la de hoy (`useWelcomeFlow`); cambia lo que se pinta:
// cabecera con el logo y «Saltar», progreso con texto, nombre y formatos sin
// tarjeta. Puntuar y las recomendaciones son los de hoy hasta En4. Va dentro
// de `SalaWelcomeShell` (fondo, tema oscuro y pie), que pone `page.tsx`.
// ============================================================

import { RateStep } from '@/app/[locale]/welcome/RateStep'
import { RecsStep } from '@/app/[locale]/welcome/RecsStep'
import { useWelcomeFlow, type WelcomeFlowProps } from '@/app/[locale]/welcome/useWelcomeFlow'
import { SalaFinishNotice } from './SalaFinishNotice'
import { SalaFormatsStep } from './SalaFormatsStep'
import { SalaNameStep } from './SalaNameStep'
import { SalaWelcomeHeader } from './SalaWelcomeHeader'
import { SalaWelcomeProgress, SALA_WELCOME_PROGRESS_ID } from './SalaWelcomeProgress'

export function SalaWelcomeFlow(props: WelcomeFlowProps) {
  const { locale, suggestChange, termsOnly = false, importMessages = null, userId = null } = props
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

  // A12: el aviso va junto a los botones del paso en el que se está.
  const finishNotice = finishFailed ? <SalaFinishNotice ref={finishNoticeRef} onContinue={continueAnyway} /> : null
  // El `h1` de cada paso lleva el progreso como descripción: al recibir el
  // foco se oye también «Paso 2 de 4: Tus formatos». Con solo la casilla no hay.
  const progressId = termsOnly ? undefined : SALA_WELCOME_PROGRESS_ID

  return (
    <>
      <div className="px-sala-margin pt-4">
        <SalaWelcomeHeader onSkip={showSkip ? finish : undefined} finishing={finishing} />
      </div>
      <main id="main" className="flex w-full max-w-2xl flex-1 flex-col gap-8 self-center px-sala-margin pb-12 pt-6">
        {!termsOnly && <SalaWelcomeProgress steps={steps} current={stepIndex} />}

        {step === 'name' && (
          <SalaNameStep
            form={nameForm}
            headingRef={headingRef}
            describedBy={progressId}
            isFirstStep={isFirstStep}
            isLast={nameLast}
            finishing={finishing}
            finishNotice={finishNotice}
            suggestChange={suggestChange}
            onBack={goBack}
            termsOnly={termsOnly}
            onSignOut={signOut}
            signingOut={signingOut}
            signOutFailed={signOutFailed}
          />
        )}

        {step === 'formats' && (
          <SalaFormatsStep
            headingRef={headingRef}
            describedBy={progressId}
            formats={formats}
            onFormatsChange={setFormats}
            finishNotice={finishNotice}
            onBack={goBack}
            onNext={goNext}
          />
        )}

        {/* Puntuar y recomendaciones: los de hoy hasta En4. */}
        {step === 'rate' && finishNotice}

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
      </main>
    </>
  )
}
