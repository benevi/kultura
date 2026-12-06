'use client'

import type { RefObject } from 'react'
import { useTranslations } from 'next-intl'
import { KButton } from '@/components/ui/KButton'
import { KInput } from '@/components/ui/KInput'
import { cn } from '@/lib/utils/index'
import { LEGAL_CONTACT_EMAIL } from '@/app/.well-known/contact'
import { AUTH_CARD } from '../login/AuthShell'
import { TermsCheckbox } from '../login/TermsCheckbox'
import type { NameForm } from './useNameForm'
import { BODY_CLASS, HEADING_CLASS } from './welcome-styles'

interface NameStepProps {
  form: NameForm
  headingRef: RefObject<HTMLHeadingElement | null>
  isFirstStep: boolean
  /** El nombre actual es el generado: la pista enseña cuál es. */
  suggestChange: boolean
  onBack: () => void
  /** En0a: solo la casilla de edad y términos (cuenta que ya hizo el onboarding). */
  termsOnly?: boolean
  /** Salida para quien no quiere aceptar (En0a): mientras falte la casilla. */
  onSignOut?: () => void
  signingOut?: boolean
  signOutFailed?: string
}

/** Paso "nombre" (+ términos si entró con Google). */
export function NameStep({ form, headingRef, isFirstStep, suggestChange, onBack, termsOnly = false, onSignOut, signingOut = false, signOutFailed = '' }: NameStepProps) {
  const tAuth = useTranslations('auth')
  const t = useTranslations('onboarding')
  const {
    username,
    changeUsername,
    savedUsername,
    usernameError,
    termsPending,
    termsChecked,
    changeTerms,
    termsError,
    saving,
    nameFailed,
    usernameRef,
    termsRef,
    submitName,
  } = form

  return (
    <section aria-labelledby="welcome-heading" className="animate-toast-in mx-auto w-full max-w-[560px]">
      <div className={AUTH_CARD}>
        {isFirstStep && !termsOnly && (
          <p className="inline-block rotate-[-4deg] rounded-pill bg-accent-lime px-3.5 py-1.5 font-display text-xs font-extrabold tracking-wide text-on-accent-lime shadow-sticker">
            {t('welcomeBadge')}
          </p>
        )}
        <h1 id="welcome-heading" ref={headingRef} tabIndex={-1} className={cn(HEADING_CLASS, isFirstStep && !termsOnly && 'mt-5')}>
          {termsOnly ? t('termsOnlyTitle') : t('nameTitle')}
        </h1>
        <p className={BODY_CLASS}>{termsOnly ? t('termsOnlyBody') : t('nameBody')}</p>

        <form onSubmit={submitName} noValidate className="mt-7 flex flex-col gap-[18px]">
          {!termsOnly && (
            <KInput
              ref={usernameRef}
              id="welcome-username"
              name="username"
              label={t('nameLabel')}
              value={username}
              onChange={(e) => changeUsername(e.target.value)}
              placeholder={t('namePlaceholder')}
              hint={suggestChange ? t('nameHintGenerated', { current: savedUsername }) : t('nameHint')}
              error={usernameError}
              aria-invalid={usernameError ? true : undefined}
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              maxLength={20}
            />
          )}

          {termsPending && (
            <TermsCheckbox
              ref={termsRef}
              id="welcome-terms"
              checked={termsChecked}
              onChange={changeTerms}
              error={termsError}
            />
          )}

          {nameFailed && (
            <p role="alert" className="rounded-2xl bg-accent-danger/10 px-[18px] py-3 font-body text-sm text-accent-danger">
              {nameFailed}
            </p>
          )}

          {signOutFailed && (
            <p role="alert" className="rounded-2xl bg-accent-danger/10 px-[18px] py-3 font-body text-sm text-accent-danger">
              {signOutFailed}
            </p>
          )}

          <KButton type="submit" size="lg" loading={saving} disabled={signingOut} className="mt-2 w-full">
            {t('continue')}
          </KButton>
          {!isFirstStep && (
            <KButton type="button" variant="secondary" size="lg" onClick={onBack} className="w-full">
              {t('back')}
            </KButton>
          )}
          {/* Mientras falte la casilla la app no se usa (En0a): siempre hay salida. */}
          {termsPending && onSignOut && (
            <KButton type="button" variant="secondary" size="lg" onClick={onSignOut} loading={signingOut} disabled={saving} className="w-full">
              {tAuth('signOut')}
            </KButton>
          )}
          {termsOnly && (
            <p className="text-center font-body text-meta text-text-secondary">
              {t('termsOnlyDelete', { email: LEGAL_CONTACT_EMAIL })}
            </p>
          )}
        </form>
      </div>
    </section>
  )
}
