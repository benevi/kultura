'use client'

import type { FormEvent, ReactNode, RefObject } from 'react'
import { useTranslations } from 'next-intl'
import { SalaButton } from '@/components/sala/SalaButton'
import { SalaIconPicker } from '@/components/sala/SalaIconPicker'
import { SalaInput } from '@/components/sala/SalaInput'
import { SalaNotice } from '@/components/sala/SalaNotice'
import { EN_ESPERA } from '@/components/auth/sala/en-espera'
import { SalaTermsFields } from '@/components/auth/sala/SalaTermsFields'
import { LEGAL_CONTACT_EMAIL } from '@/app/.well-known/contact'
import type { NameForm } from '@/app/[locale]/welcome/useNameForm'

/** Tope del nombre público (el de `USERNAME_REGEX`). */
const NAME_MAX = 20

interface SalaNameStepProps {
  form: NameForm
  headingRef: RefObject<HTMLHeadingElement | null>
  /** El progreso, que describe el `h1`. */
  describedBy?: string
  isFirstStep: boolean
  /** Último paso (puntuar primero): su botón termina el onboarding. */
  isLast?: boolean
  /** Terminando (guardando el final). */
  finishing?: boolean
  /** Aviso de fallo al terminar: junto al botón que lo provoca. */
  finishNotice?: ReactNode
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

/**
 * Paso «nombre» en «Sala» (En3): sin tarjeta ni pegatina. Nombre con contador,
 * personaje opcional (Q12) y, si entró con Google, la casilla de edad y
 * términos con la primera capa. La misma lógica que `NameStep` (`useNameForm`).
 */
export function SalaNameStep({ form, headingRef, describedBy, isFirstStep, isLast = false, finishing = false, finishNotice = null, suggestChange, onBack, termsOnly = false, onSignOut, signingOut = false, signOutFailed = '' }: SalaNameStepProps) {
  const tAuth = useTranslations('auth')
  const t = useTranslations('onboarding')
  const {
    username,
    changeUsername,
    savedUsername,
    avatarIcon,
    changeAvatarIcon,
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

  const busy = saving || finishing

  function onSubmit(e: FormEvent) {
    // A16: cerrando sesión, el botón se queda con el foco pero no envía.
    if (signingOut) return void e.preventDefault()
    submitName(e)
  }

  return (
    <section aria-labelledby="welcome-heading" data-sala-welcome-step="name" className="w-full max-w-md">
      {/* «Ya estás dentro» en el primer paso (A13); aquí, si el nombre lo es. */}
      {isFirstStep && !termsOnly ? <p className="mb-2 sala-type-label text-sala-ink-secondary">{t('welcomeBadge')}</p> : null}
      <h1 id="welcome-heading" ref={headingRef} tabIndex={-1} aria-describedby={describedBy} className="sala-type-heading outline-none [overflow-wrap:anywhere]">
        {termsOnly ? t('termsOnlyTitle') : t('nameTitle')}
      </h1>
      <p className="mt-3 sala-type-text text-sala-ink-secondary">{termsOnly ? t('termsOnlyBody') : t('nameBody')}</p>

      <form onSubmit={onSubmit} noValidate method="post" className="mt-8 flex flex-col gap-6">
        {!termsOnly && (
          <SalaInput
            ref={usernameRef}
            id="welcome-username"
            name="username"
            label={t('nameLabel')}
            value={username}
            onChange={(e) => changeUsername(e.target.value)}
            hint={suggestChange ? t('nameHintGenerated', { current: savedUsername }) : t('nameHint')}
            error={usernameError || undefined}
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            maxLength={NAME_MAX}
            counter={(count, max) => t('nameCounter', { count, max })}
          />
        )}

        {/* Q12: el personaje, opcional, aquí y no en el alta. */}
        {!termsOnly && (
          <SalaIconPicker
            legend={tAuth('chooseCharacter')}
            hint={t('characterHint')}
            name="welcome-avatar-icon"
            value={avatarIcon}
            // Guardando, lo elegido ya va en la petición: no se cambia a medias
            // (sin `disabled`, que dejaría el foco en `body`, A16).
            onChange={busy ? () => undefined : changeAvatarIcon}
            noneLabel={tAuth('chooseCharacterNone')}
            iconLabel={(key) => tAuth(`characters.${key}`)}
          />
        )}

        {/* A23: la casilla y la primera capa del art. 13, donde acepta quien
            se da de alta con Google (también desde «Entrar»). */}
        {termsPending && (
          <SalaTermsFields ref={termsRef} id="welcome-terms" checked={termsChecked} onChange={changeTerms} error={termsError || undefined} />
        )}

        {nameFailed ? <SalaNotice tone="error">{nameFailed}</SalaNotice> : null}

        {signOutFailed ? <SalaNotice tone="error">{signOutFailed}</SalaNotice> : null}

        {finishNotice}

        <div className="flex flex-col gap-3">
          <SalaButton
            type="submit"
            className={signingOut ? `w-full ${EN_ESPERA}` : 'w-full'}
            loading={busy}
            loadingLabel={tAuth('saving')}
            // `aria-disabled` propio pisa el de la carga: va con ella dentro.
            aria-disabled={busy || signingOut || undefined}
          >
            {isLast ? t('finish') : t('continue')}
          </SalaButton>
          {!isFirstStep && (
            <SalaButton variant="secondary" className="w-full" onClick={onBack}>
              {t('back')}
            </SalaButton>
          )}
          {/* Mientras falte la casilla la app no se usa (En0a): siempre hay salida. */}
          {termsPending && onSignOut && (
            <SalaButton
              variant="secondary"
              className={saving ? `w-full ${EN_ESPERA}` : 'w-full'}
              onClick={saving ? undefined : onSignOut}
              loading={signingOut}
              loadingLabel={tAuth('loading')}
              aria-disabled={saving || signingOut || undefined}
            >
              {tAuth('signOut')}
            </SalaButton>
          )}
        </div>
        {termsOnly && (
          <p className="sala-type-small text-sala-ink-secondary [overflow-wrap:anywhere]">
            {t('termsOnlyDelete', { email: LEGAL_CONTACT_EMAIL })}
          </p>
        )}
      </form>
    </section>
  )
}
