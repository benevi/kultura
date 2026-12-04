import { useEffect } from 'react'
import { useTranslations, useLocale } from 'next-intl'
import Link from 'next/link'
import { KButton } from '@/components/ui/KButton'
import { cn } from '@/lib/utils/index'
import { eyebrow, formatDay, row, type AccountSettings } from './shared'

type Props = {
  isDemo: boolean
  weeklyEmail: NonNullable<AccountSettings['weeklyEmail']>
} & Pick<AccountSettings, 'weeklyState' | 'handleWeeklyEmail'>

/**
 * F-28 (CRE-9): correo semanal, opt-in con doble confirmación por correo y el
 * texto que se acepta a la vista; la base registra versión y fecha al confirmar.
 */
export function WeeklyEmailSection({ isDemo, weeklyEmail, weeklyState, handleWeeklyEmail }: Props) {
  const t = useTranslations('settings')
  const currentLocale = useLocale()
  const saving = weeklyState === 'saving'
  // Av0c: con la confirmación pedida, reenviar el correo o anular la solicitud.
  const pending = weeklyEmail.pending === true && !weeklyEmail.weekly && !isDemo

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

  // Al anular, los botones desaparecen: el foco vuelve al interruptor.
  useEffect(() => {
    if (weeklyState === 'cancelled') document.getElementById('weekly-email-switch')?.focus()
  }, [weeklyState])

  return (
    <section id="email" className="scroll-mt-20">
      <p className={eyebrow}>{t('emailSection')}</p>
      <div className={cn(row, 'flex flex-col gap-3 rounded-bento bg-surface-default')}>
        {/* Nombre corto en la etiqueta y el texto que se acepta como
            descripción: el lector no lo repite dos veces. */}
        <div className="flex items-start justify-between gap-4">
          <div className="flex flex-col gap-1 min-w-0">
            <label htmlFor="weekly-email-switch" className="cursor-pointer text-sm font-semibold text-text-primary">
              {t('weeklyEmail')}
            </label>
            <p id="weekly-email-consent" className="text-sm font-body text-text-tertiary">
              {t.rich('weeklyEmailConsent', {
                privacy: (chunks) => (
                  <Link href={`/${currentLocale}/privacy`} className="font-semibold text-text-secondary underline hover:text-text-primary">
                    {chunks}
                  </Link>
                ),
              })}
            </p>
            {!weeklyEmail.weekly && !pending && <p className="text-meta text-text-tertiary">{t('weeklyEmailHowTo')}</p>}
          </div>
          <input
            id="weekly-email-switch"
            type="checkbox"
            role="switch"
            checked={weeklyEmail.weekly}
            // El estado (enviado, anulado…) también como descripción: al anular, el
            // foco vuelve aquí y el lector lo dice aunque se salte la región.
            aria-describedby={status ? 'weekly-email-consent weekly-email-status' : 'weekly-email-consent'}
            disabled={isDemo}
            // Mientras se guarda, aria-disabled (no disabled): el foco no se pierde (A13).
            aria-disabled={saving || undefined}
            onChange={(e) => {
              if (!saving) void handleWeeklyEmail(e.target.checked)
            }}
            className="mt-0.5 h-6 w-6 flex-shrink-0 cursor-pointer accent-accent-pink disabled:cursor-not-allowed aria-disabled:cursor-wait"
          />
        </div>
        {isDemo && <p className="text-sm text-text-tertiary">{t('weeklyEmailDemo')}</p>}
        {weeklyEmail.weekly && weeklyEmail.consentedAt ? (
          <p className="text-meta text-text-tertiary">
            {t('weeklyEmailSince', { date: formatDay(new Date(weeklyEmail.consentedAt), currentLocale) })}{' '}
            <Link href={`/${currentLocale}/calendar`} className="font-semibold text-text-secondary underline hover:text-text-primary">
              {t('weeklyEmailCalendar')}
            </Link>
          </p>
        ) : null}
        <p id="weekly-email-status" role="status" className="min-h-5 text-meta text-text-tertiary">
          {status}
        </p>
        {pending && (
          <div className="flex flex-wrap gap-2" data-weekly-pending="">
            <KButton
              variant="secondary"
              size="sm"
              className="aria-disabled:cursor-not-allowed aria-disabled:opacity-60"
              aria-disabled={saving || undefined}
              onClick={() => {
                if (!saving) void handleWeeklyEmail(true)
              }}
            >
              {t('weeklyEmailResend')}
            </KButton>
            <KButton
              variant="secondary"
              size="sm"
              className="aria-disabled:cursor-not-allowed aria-disabled:opacity-60"
              aria-disabled={saving || undefined}
              onClick={() => {
                if (!saving) void handleWeeklyEmail(false)
              }}
            >
              {t('weeklyEmailCancel')}
            </KButton>
          </div>
        )}
        {(weeklyState === 'error' || weeklyState === 'stale' || weeklyState === 'unconfirmed' || weeklyState === 'sendFailed') && (
          <p role="alert" className="text-sm text-accent-danger">
            {weeklyState === 'stale'
              ? t('weeklyEmailStale')
              : weeklyState === 'unconfirmed'
                ? t('weeklyEmailUnconfirmed')
                : weeklyState === 'sendFailed'
                  ? t('weeklyEmailSendFailed')
                  : t('weeklyEmailError')}
          </p>
        )}
      </div>
    </section>
  )
}
