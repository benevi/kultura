// ============================================================
// KULTURA — La promo del correo semanal en /calendar con «Sala» (fase 8.5 Cal4)
//
// Un `aside` sobre el panel, como la invitación del perfil: `h2` de dato, el
// texto en gris y la salida. Con la oferta, un enlace-botón secundario (no
// compite con la agenda); con el alta pendiente, un enlace suelto a Ajustes
// (reenviar o anular). Cuándo sale lo decide `emailPromoFor` (Cal0c): ni en
// error, ni con la biblioteca vacía, ni tras una baja expresa.
// De servidor y sin JS.
// ============================================================

import { Link } from '@/i18n/navigation'
import { SalaLink } from '@/components/sala/SalaLink'
import { salaButtonClasses } from '@/components/sala/sala-button-classes'
import type { CalendarT } from '@/lib/calendar/format'
import type { EmailPromo } from '@/lib/email/preferences'

/** El ancla existe en los dos Ajustes (`WeeklyEmailSection` y `SalaNotificationsSection`). */
const SETTINGS_EMAIL = '/settings#email'

export function SalaCalendarEmailPromo({ promo, t }: { promo: Exclude<EmailPromo, 'hidden'>; t: CalendarT }) {
  const pending = promo === 'pending'
  return (
    <aside
      aria-labelledby="calendar-email-promo"
      data-sala-calendar-promo={promo}
      className="mt-14 flex flex-col gap-4 bg-sala-panel p-4 sm:p-6 md:flex-row md:items-center md:justify-between md:gap-8 forced-colors:border-2 forced-colors:border-[CanvasText]"
    >
      <div className="min-w-0 max-w-prose">
        <h2 id="calendar-email-promo" className="text-balance sala-type-data [overflow-wrap:anywhere]">
          {pending ? t('emailPendingTitle') : t('emailPromoTitle')}
        </h2>
        <p className="mt-2 text-sala-ink-secondary sala-type-text">{pending ? t('emailPendingBody') : t('emailPromoBody')}</p>
      </div>
      {pending ? (
        <SalaLink variant="standalone" href={SETTINGS_EMAIL} className="shrink-0 self-start md:self-auto">
          {t('emailPendingCta')}
        </SalaLink>
      ) : (
        <Link href={SETTINGS_EMAIL} className={salaButtonClasses('secondary', 'shrink-0 self-start md:self-auto')}>
          {t('emailPromoCta')}
        </Link>
      )}
    </aside>
  )
}
