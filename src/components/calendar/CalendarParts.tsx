// ============================================================
// KULTURA — /calendar: piezas que comparten la página de hoy y la de «Sala»
// mientras dure la bandera `SALA_CALENDARIO` (fase 8.5 Cal1). Son las de
// hoy, sin cambios: el filtro (Cal3 lo pasa a «Sala»), la fila de cada
// evento (Cal2) y la promo del correo (Cal4). De servidor, sin JS propio.
// ============================================================

import { Link } from '@/i18n/navigation'
import { PosterFrame } from '@/components/media/PosterFrame'
import { KButton } from '@/components/ui/KButton'
import { cn } from '@/lib/utils/index'
import type { CalendarEvent } from '@/lib/calendar/types'
import type { EmailPromo } from '@/lib/email/preferences'
import type { CalendarT } from '@/lib/calendar/format'

/** Formatos con fechas en el calendario, en el orden del filtro. */
export const FILTER_TYPES = ['tv', 'anime', 'movie', 'game', 'manga'] as const
export type FilterType = (typeof FILTER_TYPES)[number]

export const FOCUS =
  'focus-visible:[outline-style:solid] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring'

/** Filtro por formato: enlaces (`?type=`), sin JS. */
export function CalendarFilterNav({ filter, t, tType }: { filter: FilterType | null; t: CalendarT; tType: CalendarT }) {
  return (
    <nav aria-label={t('filterLabel')} className="mb-6 -mx-4 px-4 overflow-x-auto">
      <ul className="flex gap-2 w-max">
        {[null, ...FILTER_TYPES].map((type) => {
          const active = type === filter
          return (
            <li key={type ?? 'all'}>
              <Link
                href={type ? `/calendar?type=${type}` : '/calendar'}
                aria-current={active ? 'true' : undefined}
                className={cn(
                  'inline-flex items-center min-h-11 px-4 rounded-pill text-sm font-body font-semibold whitespace-nowrap transition-colors',
                  FOCUS,
                  active
                    ? 'bg-accent-positive text-on-accent-positive'
                    : 'bg-surface-elevated text-text-secondary hover:text-text-primary'
                )}
              >
                {type ? tType(type) : t('filterAll')}
              </Link>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}

/** La ficha de la obra del evento. */
export function eventHref(event: Pick<CalendarEvent, 'mediaId'>): string {
  const i = event.mediaId.indexOf('_')
  return `/media/${event.mediaId.slice(0, i)}/${encodeURIComponent(event.mediaId.slice(i + 1))}`
}

/**
 * `id` del texto de lo que pasa. En la lista de enlaces del lector, «Sin
 * título» (o dos obras con el mismo nombre) se distinguen por lo que pasa:
 * «Sin título, Episodio 9».
 */
export function eventWhatId(event: Pick<CalendarEvent, 'id'>): string {
  return `cal-what-${event.id.replace(/[^\w:-]/g, '-')}`
}

export function EventRow({ event, title, what, typeLabel }: { event: CalendarEvent; title: string; what: string; typeLabel: string }) {
  const href = eventHref(event)
  const whatId = eventWhatId(event)
  return (
    <li className="flex gap-4 rounded-bento bg-surface-default p-3">
      {/* Portada de tamaño fijo con el gradiente siempre detrás (CLS 0). */}
      <PosterFrame
        seed={event.mediaId}
        title={title}
        poster={event.poster}
        sizes="48px"
        radius="sm"
        initials={false}
        zoom={false}
        className="h-[72px] w-12 shrink-0"
      />
      <div className="flex min-w-0 flex-1 flex-col justify-center gap-1">
        <Link
          href={href}
          aria-describedby={whatId}
          className={cn('font-body font-semibold text-text-primary hover:underline rounded-lg self-start', FOCUS)}
        >
          {title}
        </Link>
        <p id={whatId} className="text-sm text-text-secondary">
          {what}
        </p>
        <p className="text-xs text-text-tertiary">{typeLabel}</p>
      </div>
    </li>
  )
}

/** Promo del correo semanal (Cal0c): oferta o «revisa tu correo». `hidden` no se pinta. */
export function CalendarEmailPromo({ promo, t }: { promo: Exclude<EmailPromo, 'hidden'>; t: CalendarT }) {
  return (
    <aside
      aria-labelledby="calendar-email-promo"
      className="mt-10 flex flex-wrap items-center justify-between gap-4 rounded-bento bg-surface-default px-5 py-5 sm:px-6"
    >
      <div className="flex flex-col gap-1 min-w-0 max-w-md">
        <h2 id="calendar-email-promo" className="font-display text-lg font-bold text-text-primary">
          {promo === 'pending' ? t('emailPendingTitle') : t('emailPromoTitle')}
        </h2>
        <p className="text-sm text-text-secondary">
          {promo === 'pending' ? t('emailPendingBody') : t('emailPromoBody')}
        </p>
      </div>
      {promo === 'offer' ? (
        <KButton asChild variant="tonal" size="lg">
          <Link href="/settings#email">{t('emailPromoCta')}</Link>
        </KButton>
      ) : (
        // Pendiente: sin llamada a la acción, pero con salida (reenviar o anular).
        <Link href="/settings#email" className={cn('text-sm font-semibold text-text-primary underline rounded-lg', FOCUS)}>
          {t('emailPendingCta')}
        </Link>
      )}
    </aside>
  )
}
