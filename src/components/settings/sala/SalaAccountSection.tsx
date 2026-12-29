'use client'

// ============================================================
// KULTURA — Ajustes en «Sala» › Cuenta (fase 8.5 A1, bandera SALA_AJUSTES)
//
// El correo (con su cambio en línea, la misma lógica de `useAccountSettings`)
// y «Cambiar contraseña», que lleva a la pantalla de contraseña nueva de hoy.
// «Revisa {correo}» va en una región que ya estaba, para que se anuncie. La
// demo no cambia ni correo ni contraseña.
// ============================================================

import Link from 'next/link'
import { useLocale, useTranslations } from 'next-intl'
import { SalaButton } from '@/components/sala/SalaButton'
import { SalaInput } from '@/components/sala/SalaInput'
import { SalaNotice } from '@/components/sala/SalaNotice'
import type { AccountSettings } from '@/hooks/useAccountSettings'
import { useFocusBack } from '@/hooks/useFocusBack'

type Props = {
  userEmail: string
  isDemo: boolean
  emailConfirmed: boolean
  settings: Pick<
    AccountSettings,
    | 'emailFormOpen'
    | 'setEmailFormOpen'
    | 'newEmail'
    | 'setNewEmail'
    | 'emailError'
    | 'setEmailError'
    | 'emailSending'
    | 'emailSentTo'
    | 'setEmailSentTo'
    | 'newEmailRef'
    | 'handleChangeEmail'
  >
}

export function SalaAccountSection({ userEmail, isDemo, emailConfirmed, settings: s }: Props) {
  const t = useTranslations('settings')
  const locale = useLocale()
  const changeEmailRef = useFocusBack<HTMLButtonElement>(s.emailFormOpen)

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="flex min-w-0 flex-col gap-1">
            <span className="sala-type-label">{t('email')}</span>
            <span className="sala-type-text break-all text-sala-ink-secondary">{userEmail}</span>
          </div>
          {!isDemo && !s.emailFormOpen ? (
            <SalaButton
              ref={changeEmailRef}
              variant="secondary"
              onClick={() => {
                s.setEmailFormOpen(true)
                s.setEmailSentTo(null)
                s.setEmailError('')
              }}
            >
              {t('changeEmail')}
            </SalaButton>
          ) : null}
        </div>

        <div role="status" data-sala-settings-notice="email">
          {s.emailSentTo || emailConfirmed ? (
            <SalaNotice tone="success" live="off">
              {s.emailSentTo ? t('changeEmailSent', { email: s.emailSentTo }) : t('emailConfirmed')}
            </SalaNotice>
          ) : null}
        </div>

        {s.emailFormOpen ? (
          <form onSubmit={s.handleChangeEmail} noValidate className="flex flex-col gap-4">
            <SalaInput
              ref={s.newEmailRef}
              id="sala-new-email"
              name="email"
              type="email"
              inputMode="email"
              autoComplete="email"
              label={t('newEmail')}
              hint={t('changeEmailHint')}
              value={s.newEmail}
              onChange={(e) => s.setNewEmail(e.target.value)}
              error={s.emailError || undefined}
              aria-required="true"
              autoFocus
              fieldClassName="max-w-[28rem]"
            />
            <div className="flex flex-wrap gap-3">
              <SalaButton
                type="button"
                variant="quiet"
                onClick={() => {
                  s.setEmailFormOpen(false)
                  s.setNewEmail('')
                  s.setEmailError('')
                }}
              >
                {t('changeEmailCancel')}
              </SalaButton>
              <SalaButton type="submit" variant="primary" loading={s.emailSending} loadingLabel={t('sala.emailSending')}>
                {t('changeEmailSubmit')}
              </SalaButton>
            </div>
          </form>
        ) : null}
      </div>

      <div className="flex flex-wrap items-end justify-between gap-4">
        {isDemo ? (
          <p className="sala-type-text text-sala-ink-secondary">{t('demoCredentialsLocked')}</p>
        ) : (
          <>
            <div className="flex min-w-0 max-w-[28rem] flex-col gap-1">
              <span className="sala-type-label">{t('sala.password')}</span>
              <span className="sala-type-text text-sala-ink-secondary">{t('changePasswordHint')}</span>
            </div>
            <SalaButton variant="secondary" asChild>
              <Link href={`/${locale}/reset-password?next=${encodeURIComponent(`/${locale}/settings`)}`}>
                {t('changePassword')}
              </Link>
            </SalaButton>
          </>
        )}
      </div>
    </div>
  )
}
