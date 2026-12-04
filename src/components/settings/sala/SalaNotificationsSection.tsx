'use client'

// ============================================================
// KULTURA — Ajustes en «Sala» › Avisos (fase 8.5 A3, SALA_AJUSTES)
//
// El correo semanal (F-28) y los avisos push de este dispositivo (F-33), cada
// uno con su `h3` y un `SalaSwitch` (`role="switch"` nativo, fila de 48 px).
// La lógica es la de hoy (`useAccountSettings`, `usePushSettings`): mismo
// doble opt-in, mismo permiso al pulsar, mismas condiciones para enseñarse
// (las decide quien monta la sección: banderas `WEEKLY_EMAIL` y
// `PUSH_ENABLED`, claves, migraciones, demo).
//
// - El texto que se acepta (`weeklyEmailConsent`) va como descripción del
//   interruptor, tal cual: la base registra su versión
//   (`WEEKLY_EMAIL_CONSENT_VERSION`). No se toca sin subir la versión.
// - Si no se ha podido guardar, `error` del interruptor (que vuelve a lo que
//   de verdad está guardado). Lo demás, en una región que ya estaba.
// - Anclas `#email` y `#push` como hoy (los correos enlazan a `#email`).
// ============================================================

import { useEffect } from 'react'
import Link from 'next/link'
import { useLocale, useTranslations } from 'next-intl'
import { SalaButton } from '@/components/sala/SalaButton'
import { SalaLink } from '@/components/sala/SalaLink'
import { SalaSwitch } from '@/components/sala/SalaSwitch'
import type { AccountSettings } from '@/hooks/useAccountSettings'
import { formatDay } from '@/lib/settings/format-day'

type Props = {
  isDemo: boolean
  weeklyEmail: AccountSettings['weeklyEmail']
  weeklyState: AccountSettings['weeklyState']
  handleWeeklyEmail: AccountSettings['handleWeeklyEmail']
  /** `null`: push no se enseña (sin bandera, claves o migración, o aún cargando). */
  push: AccountSettings['push'] | null
}

const SUB = 'sala-type-label'
const SWITCH_ID = 'sala-weekly-email'
const STATUS_ID = 'sala-weekly-email-status'
/** `aria-disabled` no cambia el aspecto del botón: mientras guarda, como deshabilitado. */
const BUSY = 'aria-disabled:cursor-not-allowed aria-disabled:opacity-60'

export function SalaNotificationsSection({ isDemo, weeklyEmail, weeklyState, handleWeeklyEmail, push }: Props) {
  return (
    <div className="flex flex-col gap-8">
      {weeklyEmail !== null ? (
        <WeeklyEmail isDemo={isDemo} weeklyEmail={weeklyEmail} weeklyState={weeklyState} handleWeeklyEmail={handleWeeklyEmail} />
      ) : null}
      {push !== null ? <Push isDemo={isDemo} push={push} /> : null}
    </div>
  )
}

function WeeklyEmail({
  isDemo,
  weeklyEmail,
  weeklyState,
  handleWeeklyEmail,
}: {
  isDemo: boolean
  weeklyEmail: NonNullable<AccountSettings['weeklyEmail']>
  weeklyState: AccountSettings['weeklyState']
  handleWeeklyEmail: AccountSettings['handleWeeklyEmail']
}) {
  const t = useTranslations('settings')
  const locale = useLocale()
  const saving = weeklyState === 'saving'
  // Av0c: con la confirmación pedida, el interruptor sigue apagado (no llega
  // nada) y aquí se puede reenviar el correo o anular la solicitud.
  const pending = weeklyEmail.pending === true && !weeklyEmail.weekly && !isDemo

  // Al anular, los botones desaparecen: el foco vuelve al interruptor.
  useEffect(() => {
    if (weeklyState === 'cancelled') document.getElementById(SWITCH_ID)?.focus()
  }, [weeklyState])

  const status =
    weeklyState === 'on'
      ? t('weeklyEmailOn')
      : weeklyState === 'off'
        ? t('weeklyEmailOff')
        : weeklyState === 'cancelled'
          ? t('weeklyEmailCancelled')
          : weeklyState === 'resent'
            ? t('weeklyEmailResent')
            : weeklyState === 'saving' && pending
              ? t('saving')
          : weeklyState === 'pending'
          ? t('weeklyEmailPending')
          : weeklyState === 'cooldown'
            ? t('weeklyEmailCooldown')
            : weeklyState === 'dailyLimit'
              ? t('weeklyEmailDailyLimit')
              : weeklyState === 'busy'
                ? t('weeklyEmailBusy')
                : ''
  const error =
    weeklyState === 'stale'
      ? t('weeklyEmailStale')
      : weeklyState === 'unconfirmed'
        ? t('weeklyEmailUnconfirmed')
        : weeklyState === 'sendFailed'
          ? t('weeklyEmailSendFailed')
          : weeklyState === 'error'
            ? t('weeklyEmailError')
            : undefined

  return (
    <div id="email" className="flex scroll-mt-24 flex-col gap-3" data-sala-weekly-email="">
      <h3 className={SUB}>{t('emailSection')}</h3>
      <SalaSwitch
        id={SWITCH_ID}
        label={t('weeklyEmail')}
        // Enlace a /privacy dentro del texto que se acepta (Q12): va en la
        // descripción, fuera del <label>, así que no se pulsa el interruptor.
        hint={t.rich('weeklyEmailConsent', { privacy: (chunks) => <SalaLink href="/privacy">{chunks}</SalaLink> })}
        checked={weeklyEmail.weekly}
        disabled={isDemo}
        // Mientras se guarda, aria-disabled (no disabled): el foco se queda en el interruptor (A13).
        aria-disabled={saving || undefined}
        // El estado (enviado, anulado…) también como descripción: al anular, el
        // foco vuelve aquí y el lector lo dice aunque se salte la región.
        aria-describedby={status ? STATUS_ID : undefined}
        onChange={(e) => {
          if (!saving) void handleWeeklyEmail(e.target.checked)
        }}
        error={error}
      />
      {!weeklyEmail.weekly && !isDemo && !pending ? (
        <p className="sala-type-small text-sala-ink-secondary">{t('weeklyEmailHowTo')}</p>
      ) : null}
      {isDemo ? <p className="sala-type-small text-sala-ink-secondary">{t('weeklyEmailDemo')}</p> : null}
      {weeklyEmail.weekly && weeklyEmail.consentedAt ? (
        <p className="sala-type-small text-sala-ink-secondary">
          {t('weeklyEmailSince', { date: formatDay(new Date(weeklyEmail.consentedAt), locale) })}{' '}
          <Link href={`/${locale}/calendar`} className="font-semibold text-sala-ink underline sala-focused:sala-focus">
            {t('weeklyEmailCalendar')}
          </Link>
        </p>
      ) : null}
      <p id={STATUS_ID} role="status" data-sala-settings-notice="weekly-email" className="sala-type-small text-sala-ink-secondary">
        {status}
      </p>
      {pending ? (
        <div className="flex flex-wrap gap-3" data-sala-weekly-pending="">
          <SalaButton
            variant="secondary"
            className={BUSY}
            aria-disabled={saving || undefined}
            onClick={() => {
              if (!saving) void handleWeeklyEmail(true)
            }}
          >
            {t('weeklyEmailResend')}
          </SalaButton>
          <SalaButton
            variant="quiet"
            className={BUSY}
            aria-disabled={saving || undefined}
            onClick={() => {
              if (!saving) void handleWeeklyEmail(false)
            }}
          >
            {t('weeklyEmailCancel')}
          </SalaButton>
        </div>
      ) : null}
    </div>
  )
}

function Push({ isDemo, push }: { isDemo: boolean; push: AccountSettings['push'] }) {
  const t = useTranslations('push.settings')
  const saving = push.state === 'saving'

  const status = saving
    ? t('saving')
    : push.notice === 'allOff'
      ? t('allOff')
      : push.notice === 'dismissed'
        ? t('dismissed')
        : push.state === 'on'
          ? t('on')
          : push.state === 'off'
            ? t('off')
            : ''
  const blocked =
    push.state === 'unsupported' ? t('unsupported') : push.state === 'ios_install' ? t('iosInstall') : push.state === 'denied' ? t('denied') : null

  return (
    <div id="push" className="flex scroll-mt-24 flex-col gap-3" data-sala-push="">
      <h3 className={SUB}>{t('section')}</h3>
      <SalaSwitch
        id="sala-push"
        label={t('label')}
        hint={t('description')}
        checked={push.state === 'on'}
        disabled={isDemo || !['on', 'off', 'saving'].includes(push.state)}
        // Mientras se guarda, aria-disabled (no disabled): el foco se queda en el interruptor.
        aria-disabled={saving || undefined}
        onChange={(e) => {
          if (saving) return
          void (e.target.checked ? push.enable() : push.disable())
        }}
        error={push.notice === 'error' ? t('error') : undefined}
      />
      {isDemo ? (
        <p className="sala-type-small text-sala-ink-secondary">{t('demo')}</p>
      ) : blocked ? (
        <p className="sala-type-small text-sala-ink-secondary">{blocked}</p>
      ) : null}
      <p role="status" data-sala-settings-notice="push" className="sala-type-small text-sala-ink-secondary">
        {status}
      </p>
      {!isDemo && push.otherDevices > 0 ? (
        <div className="flex flex-col items-start gap-1">
          <p className="sala-type-small text-sala-ink-secondary">{t('otherDevices', { count: push.otherDevices })}</p>
          {/* El quieto lleva relleno sin borde: `-ms-6` alinea su texto con el de arriba (como en L3 y L5). */}
          <SalaButton
            variant="quiet"
            className="-ms-6"
            aria-disabled={saving || undefined}
            onClick={() => {
              if (!saving) void push.disable(true)
            }}
          >
            {t('disableAll')}
          </SalaButton>
        </div>
      ) : null}
    </div>
  )
}
