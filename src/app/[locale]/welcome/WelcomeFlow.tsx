'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { useTranslations, type AbstractIntlMessages } from 'next-intl'
import { Logo } from '@/components/layout/Logo'
import { KButton } from '@/components/ui/KButton'
import { AuthError } from '../login/AuthError'
import { ApiError } from '@/lib/api/client'
import { updateSettings } from '@/lib/settings/client'
import { SETTINGS_ERRORS } from '@/lib/settings/errors'
import { pickStarterTitles } from '@/lib/recommendations/starter-titles'
import { getSupabase } from '@/lib/supabase/lazy'
import { unsubscribeCurrentDevice } from '@/lib/push/client'
import { clearAllProgress } from '@/lib/import/import-storage'
import type { MediaType } from '@/types/media'
import { FormatsStep } from './FormatsStep'
import { NameStep } from './NameStep'
import { RateStep } from './RateStep'
import { RecsStep } from './RecsStep'
import { WelcomeProgress } from './WelcomeProgress'
import { useNameForm } from './useNameForm'
import { useStarterRatings } from './useStarterRatings'
import { useWelcomeSteps } from './useWelcomeSteps'
import { SalaWelcomeHeader } from '@/components/welcome/sala/SalaWelcomeHeader'
import { SalaWelcomeProgress } from '@/components/welcome/sala/SalaWelcomeProgress'
import { SalaNameStep } from '@/components/welcome/sala/SalaNameStep'
import { SalaFormatsStep } from '@/components/welcome/sala/SalaFormatsStep'
import { SalaFinishNotice } from '@/components/welcome/sala/SalaFinishNotice'

interface WelcomeFlowProps {
  locale: 'es' | 'en'
  /** Destino al terminar (ya saneado en el servidor). */
  next: string
  currentUsername: string
  /** Personaje que ya tiene la cuenta (Q12: se elige en el paso del nombre). */
  currentAvatarIcon?: string | null
  /** El nombre actual es el generado (`u_xxxxxx`): se invita a cambiarlo. */
  suggestChange: boolean
  /** Alta con Google: falta la casilla de edad y términos (SEG-7). */
  needsTerms: boolean
  /**
   * En0a: la cuenta ya hizo el onboarding y solo le falta aceptar los términos
   * (anterior a la casilla, o alta con Google que salió sin marcarla). Solo se
   * pinta la casilla, sin saltar ni progreso, con «Cerrar sesión» como salida.
   */
  termsOnly?: boolean
  /** F-26: textos del paso opcional "Importar" (sin ellos no se ofrece). */
  importMessages?: AbstractIntlMessages | null
  /** F-26: cuenta de la sesión, para el avance guardado del importador. */
  userId?: string | null
  /**
   * En3 (SALA_ENTRADA): cabecera, progreso, nombre y formatos en «Sala»,
   * dentro de `SalaWelcomeShell`. Puntuar y recomendaciones siguen como hoy
   * hasta En4. La lógica es la misma.
   */
  sala?: boolean
}

export function WelcomeFlow({ locale, next, currentUsername, currentAvatarIcon = null, suggestChange, needsTerms, termsOnly = false, importMessages = null, userId = null, sala = false }: WelcomeFlowProps) {
  const t = useTranslations('onboarding')
  const router = useRouter()

  const { steps, step, setStep, stepIndex, isFirstStep, goNext, goBack, headingRef } = useWelcomeSteps(needsTerms, termsOnly)
  const isLastStep = stepIndex === steps.length - 1
  // Puntuar primero (En0f): el nombre cierra el recorrido y su botón termina.
  const nameLast = !termsOnly && steps[steps.length - 1] === 'name'

  // Paso "nombre" (+ personaje, y términos si entró con Google)
  const nameForm = useNameForm({
    currentUsername,
    currentAvatarIcon,
    suggestChange,
    needsTerms,
    // En0a: con solo la casilla, al guardarla se vuelve a donde iba.
    onDone: termsOnly ? () => router.replace(next) : nameLast ? () => void finish() : goNext,
    deferSave: nameLast,
  })

  // Paso "formatos" (o filtro dentro de "puntuar")
  const [formats, setFormats] = useState<MediaType[]>([])

  // Paso "puntuar"
  const titles = useMemo(() => pickStarterTitles(formats), [formats])
  const ratings = useStarterRatings(locale)

  const [finishing, setFinishing] = useState(false)
  // A12: no se ha podido guardar el final; se dice y se puede seguir igual.
  const [finishFailed, setFinishFailed] = useState(false)
  const finishNoticeRef = useRef<HTMLDivElement>(null)
  // Al cambiar de paso, el aviso ya no corresponde a lo que se ve.
  useEffect(() => setFinishFailed(false), [step])
  // Visible aunque se haya pulsado «Saltar», arriba (sin mover el foco).
  useEffect(() => {
    if (finishFailed) finishNoticeRef.current?.scrollIntoView?.({ block: 'nearest' })
  }, [finishFailed])

  // En0a: quien no quiere aceptar los términos puede salir.
  const [signingOut, setSigningOut] = useState(false)
  const [signOutFailed, setSignOutFailed] = useState('')

  async function signOut() {
    if (signingOut) return
    setSigningOut(true)
    setSignOutFailed('')
    try {
      await unsubscribeCurrentDevice().catch(() => undefined)
      const supabase = await getSupabase()
      const { error } = await supabase.auth.signOut()
      if (error) throw error
      clearAllProgress()
      router.replace(`/${locale}/login`)
    } catch {
      // Con la sesión aún viva, /login devolvería aquí: se dice y se queda.
      setSignOutFailed(t('signOutError'))
      setSigningOut(false)
    }
  }

  // -------------------------------------------------------------------------
  // Fin (o saltar)
  // -------------------------------------------------------------------------

  async function finish() {
    if (finishing || nameForm.saving) return
    setFinishFailed(false)
    // SEG-7: todo se puede saltar MENOS la casilla de edad y términos (alta
    // con Google). Sin marcarla, "Saltar" se queda en el paso 1 y lo explica.
    if (nameForm.termsPending && !nameForm.termsChecked) {
      setStep('name')
      nameForm.requireTerms({ focus: true })
      return
    }
    // A12: el nombre escrito (y el personaje) van con el final, también al
    // saltar. Si el nombre no vale, se vuelve a él en vez de perderlo.
    const pending = nameForm.collect()
    if (!pending) {
      setStep('name')
      nameForm.focusUsername()
      return
    }
    setFinishing(true)
    await ratings.flushRatings()
    // Casilla marcada pero aún sin guardar (salta desde el paso 1): va junta.
    const patch = { ...pending, ...(nameForm.termsPending ? { accept_terms: true as const } : {}), onboarding_done: true as const }
    let failure: unknown = null
    await updateSettings(patch).catch((err: unknown) => {
      failure = err ?? new Error('failed')
    })
    if (!failure) {
      router.replace(next)
      return
    }
    setFinishing(false)
    if (failure instanceof ApiError && failure.message === SETTINGS_ERRORS.termsRequired) {
      // El servidor no tiene la aceptación: de vuelta a la casilla.
      setStep('name')
      // A39: el foco va a la casilla, que lee el error como descripción.
      nameForm.requireTerms({ focus: true })
      return
    }
    if (nameForm.nameServerError(failure)) {
      // Nombre cogido o reservado: al campo, con su error.
      setStep('name')
      nameForm.focusUsername()
      return
    }
    // A12: cualquier otro fallo se dice; se puede reintentar o seguir igual
    // (la bienvenida se volverá a ofrecer al entrar).
    setFinishFailed(true)
  }

  // A12: el aviso va junto al botón que termina (en el paso que lo tiene);
  // si se saltó desde otro paso, también ahí, encima de sus botones.
  const finishNotice = !finishFailed ? null : sala ? (
    <SalaFinishNotice ref={finishNoticeRef} onContinue={() => router.replace(next)} />
  ) : (
    <div ref={finishNoticeRef}>
      <AuthError
        action={
          <KButton type="button" variant="secondary" size="md" onClick={() => router.replace(next)} className="mt-3">
            {t('finishAnyway')}
          </KButton>
        }
      >
        {t('finishError')}
      </AuthError>
    </div>
  )

  // En el último paso, si es el del nombre, su botón ya termina guardando:
  // «Saltar» haría lo mismo y diría lo contrario.
  const showSkip = !termsOnly && !(nameLast && step === 'name')

  // Puntuar y recomendaciones: los de hoy también en «Sala» hasta En4.
  const rateStep = step === 'rate' && (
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
  )
  const recsStep = step === 'recs' && (
    <RecsStep headingRef={headingRef} ratings={ratings} isLast={isLastStep} finishing={finishing} finishNotice={finishNotice} onBack={goBack} onNext={goNext} onFinish={finish} />
  )

  if (sala) {
    return (
      <>
        <div className="px-sala-margin pt-4">
          <SalaWelcomeHeader onSkip={showSkip ? finish : undefined} finishing={finishing} />
        </div>
        <main id="main" className="flex w-full max-w-2xl flex-1 flex-col gap-8 self-center px-sala-margin pb-12 pt-6">
          {!termsOnly && <SalaWelcomeProgress steps={steps} current={stepIndex} />}

          {step === 'name' && (
            <SalaNameStep form={nameForm} headingRef={headingRef} isFirstStep={isFirstStep} isLast={nameLast} finishing={finishing} finishNotice={finishNotice} suggestChange={suggestChange} onBack={goBack} termsOnly={termsOnly} onSignOut={signOut} signingOut={signingOut} signOutFailed={signOutFailed} />
          )}

          {(step === 'formats' || step === 'rate') && finishNotice}

          {step === 'formats' && (
            <SalaFormatsStep headingRef={headingRef} formats={formats} onFormatsChange={setFormats} onBack={goBack} onNext={goNext} />
          )}

          {rateStep}
          {recsStep}
        </main>
      </>
    )
  }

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

        {rateStep}

        {recsStep}
      </div>
    </main>
  )
}
