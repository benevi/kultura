'use client'

// ============================================================
// KULTURA — La bienvenida en «Sala» (fase 8.5 En3, bandera SALA_ENTRADA)
//
// La misma lógica que la de hoy (`useWelcomeFlow`); cambia lo que se pinta:
// cabecera con el logo y «Saltar», progreso con texto, nombre y formatos sin
// tarjeta (En3), y puntuar y las recomendaciones (En4). Va dentro de
// `SalaWelcomeShell` (fondo, tema oscuro y pie), que pone `page.tsx`.
// ============================================================

// El rótulo de los pósteres sin portada (puntuar y «Para ti»). Solo viaja con
// la bandera: `page.tsx` elige esta vista.
import '@/styles/sala/title.css'
import { useWelcomeFlow, type WelcomeFlowProps } from '@/app/[locale]/welcome/useWelcomeFlow'
import { cn } from '@/lib/utils/index'
import { SalaFinishNotice } from './SalaFinishNotice'
import { SalaFormatsStep } from './SalaFormatsStep'
import { SalaNameStep } from './SalaNameStep'
import { SalaRateStep } from './SalaRateStep'
import { SalaRecsStep } from './SalaRecsStep'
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
      {/* Puntuar y recomendaciones son rejillas: más anchas que un formulario. */}
      <main
        id="main"
        className={cn(
          'flex w-full flex-1 flex-col gap-8 self-center px-sala-margin pb-12 pt-6',
          step === 'rate' || step === 'recs' ? 'max-w-5xl' : 'max-w-2xl'
        )}
      >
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

        {step === 'rate' && (
          <SalaRateStep
            headingRef={headingRef}
            describedBy={progressId}
            locale={locale}
            isFirstStep={isFirstStep}
            showFormatFilter={!steps.includes('formats')}
            formats={formats}
            onFormatsChange={setFormats}
            titles={titles}
            ratings={ratings}
            importMessages={importMessages}
            userId={userId}
            finishNotice={finishNotice}
            onBack={goBack}
            onNext={goNext}
          />
        )}

        {step === 'recs' && (
          <SalaRecsStep
            headingRef={headingRef}
            describedBy={progressId}
            ratings={ratings}
            isLast={isLastStep}
            finishing={finishing}
            finishNotice={finishNotice}
            onBack={goBack}
            onNext={goNext}
            onFinish={finish}
          />
        )}
      </main>
    </>
  )
}
