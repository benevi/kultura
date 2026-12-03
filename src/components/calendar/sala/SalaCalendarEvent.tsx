// ============================================================
// KULTURA — /calendar «Sala»: un evento (fase 8.5 Cal2)
//
// `SalaWorkCard variant="row"`: la tarjeta entera es el enlace a la ficha
// (objetivo grande, K11) y su nombre es solo el título, con su `lang` si se
// sabe (K10); debajo, el título original en su escritura (biblia §3). El
// formato va en palabras y lo que pasa en `detail`, con la hora delante en
// la zona del navegador (`CalendarLocalTime`). Póster 2/3 para todos, también
// los juegos: la columna de pósteres queda alineada.
// ============================================================

import { SalaWorkCard } from '@/components/sala/SalaWorkCard'
import { eventHref, eventWhatId } from '@/components/calendar/CalendarParts'
import { describeEvent, eventTitle, type CalendarT } from '@/lib/calendar/format'
import type { CalendarEvent } from '@/lib/calendar/types'
import { CalendarLocalTime } from './CalendarLocalTime'
import { CALENDAR_TIME_CLASS } from './calendar-time'

export function SalaCalendarEvent({
  event,
  day,
  t,
  tType,
  locale,
  action,
}: {
  event: CalendarEvent
  /** Día del encabezado (en Madrid), o `null` si el evento no tiene día exacto. */
  day: string | null
  t: CalendarT
  tType: CalendarT
  locale: string
  /** Cal5: «Visto» / «Leído», fuera del enlace. */
  action?: React.ReactNode
}) {
  const whatId = eventWhatId(event)
  const timeId = `${whatId}-time`
  const madrid = event.time ? t('madridTime', { time: event.time }) : null
  const original = event.originalTitle?.text.trim() ? event.originalTitle : null
  return (
    <SalaWorkCard
      variant="row"
      href={eventHref(event)}
      title={eventTitle(event, t)}
      titleLang={event.title.trim() ? (event.titleLang ?? undefined) : undefined}
      // Sin idioma se enseña igual, sin marcar (como en la ficha).
      originalTitle={original ? { text: original.text, lang: original.lang ?? undefined } : undefined}
      format={event.type}
      formatLabel={tType(event.type)}
      poster={event.poster}
      ratio="2/3"
      headingLevel="none"
      action={action}
      // Al llegar al enlace se oye cuándo y qué: «Frieren, enlace, 07:30, Episodio 9».
      aria-describedby={madrid ? `${timeId} ${whatId}` : whatId}
      detail={
        <p>
          {madrid ? (
            <>
              {event.at && day ? (
                <CalendarLocalTime id={timeId} at={event.at} day={day} locale={locale}>
                  {madrid}
                </CalendarLocalTime>
              ) : (
                <span id={timeId} className={CALENDAR_TIME_CLASS}>
                  {madrid}
                </span>
              )}
              <span aria-hidden="true"> · </span>
              <span className="sr-only">, </span>
            </>
          ) : null}
          <span id={whatId}>{describeEvent(event, t, locale, { time: false })}</span>
        </p>
      }
    />
  )
}
