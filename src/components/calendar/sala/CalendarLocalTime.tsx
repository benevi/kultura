'use client'

// ============================================================
// KULTURA — /calendar «Sala»: la hora de un evento en la zona del navegador
// (fase 8.5 Cal2, Q3 b).
//
// El servidor pinta la hora de Madrid con su etiqueta («23:30 (hora de
// Madrid)»), que es lo que se ve sin JS y en el primer pintado. Al montar,
// se cambia por la hora de quien mira, en su zona, sin guardar nada; si en
// su zona el evento cae otro día que el del encabezado, se dice el día
// («jueves 3, 07:30»). El cambio no se anuncia: no es una novedad, es la
// misma hora dicha de otra forma.
//
// Los encabezados de día siguen siendo los de Madrid (los decide el
// servidor): fuera de esa zona, `CalendarZoneNote` lo dice una vez. Sin `at`
// (calendarios guardados antes de Cal2) se queda la de Madrid.
// ============================================================

import * as React from 'react'
import { CALENDAR_TIME_ZONE, dateInZone } from '@/lib/calendar/types'
import { CALENDAR_TIME_CLASS } from './calendar-time'

export interface CalendarLocalTimeProps {
  /** Instante ISO 8601. */
  at: string
  /** Día del encabezado bajo el que va (AAAA-MM-DD, en Madrid). */
  day: string
  locale: string
  /** Lo que se ve antes de montar: la hora de Madrid con su etiqueta. */
  children: React.ReactNode
  /** Para `aria-describedby` de la tarjeta: la hora se oye al llegar al enlace. */
  id?: string
  /** Zona a mano (tests). Por defecto, la del navegador. */
  timeZone?: string
}

/** La zona del navegador («Asia/Tokyo»). */
function browserTimeZone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone
}

function intlLocale(locale: string): string {
  return locale === 'en' ? 'en-GB' : 'es-ES'
}

/** La hora en la zona dada, con el día delante si no es `day`. `null` si el instante no vale. */
export function localTimeLabel(at: string, day: string, locale: string, timeZone?: string): string | null {
  const instant = new Date(at)
  if (Number.isNaN(instant.getTime())) return null
  try {
    const sameDay = dateInZone(instant, timeZone ?? browserTimeZone()) === day
    return new Intl.DateTimeFormat(intlLocale(locale), {
      timeZone,
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
      ...(sameDay ? {} : { weekday: 'long', day: 'numeric' }),
    }).format(instant)
  } catch {
    return null
  }
}

export function CalendarLocalTime({ at, day, locale, children, id, timeZone }: CalendarLocalTimeProps) {
  const [local, setLocal] = React.useState<string | null>(null)
  React.useEffect(() => {
    // Después de hidratar: el primer pintado es igual que el del servidor.
    setLocal(localTimeLabel(at, day, locale, timeZone))
  }, [at, day, locale, timeZone])
  return (
    <time id={id} dateTime={at} data-calendar-time={local ? 'local' : 'madrid'} className={CALENDAR_TIME_CLASS}>
      {local ?? children}
    </time>
  )
}

/** Nombre de la zona en el idioma de la página («hora estándar de Japón»), o su id. */
export function zoneName(timeZone: string, locale: string): string {
  try {
    const parts = new Intl.DateTimeFormat(intlLocale(locale), { timeZone, timeZoneName: 'longGeneric' }).formatToParts(new Date())
    return parts.find((p) => p.type === 'timeZoneName')?.value ?? timeZone
  } catch {
    return timeZone
  }
}

/**
 * Fuera de la zona de Madrid, una nota (una por página): las horas están en
 * la de quien mira y los días, en la de Madrid. En Madrid, nada. `template`
 * llega traducido del servidor con `{zone}` sin rellenar.
 */
export function CalendarZoneNote({ template, locale, timeZone }: { template: string; locale: string; timeZone?: string }) {
  const [zone, setZone] = React.useState<string | null>(null)
  React.useEffect(() => {
    const tz = timeZone ?? browserTimeZone()
    setZone(tz && tz !== CALENDAR_TIME_ZONE ? zoneName(tz, locale) : null)
  }, [locale, timeZone])
  if (!zone) return null
  return (
    <p data-calendar-zone-note="" className="mt-2 max-w-prose text-sala-ink-secondary sala-type-small">
      {template.replace('{zone}', zone)}
    </p>
  )
}
