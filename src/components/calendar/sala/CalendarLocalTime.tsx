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
// servidor). Sin `at` (calendarios guardados antes de Cal2) se queda la de
// Madrid.
// ============================================================

import * as React from 'react'

export interface CalendarLocalTimeProps {
  /** Instante ISO 8601. */
  at: string
  /** Día del encabezado bajo el que va (AAAA-MM-DD, en Madrid). */
  day: string
  locale: string
  /** Lo que se ve antes de montar: la hora de Madrid con su etiqueta. */
  children: React.ReactNode
}

function intlLocale(locale: string): string {
  return locale === 'en' ? 'en-GB' : 'es-ES'
}

/** La hora en la zona dada, con el día delante si no es `day`. `null` si el instante no vale. */
export function localTimeLabel(at: string, day: string, locale: string, timeZone?: string): string | null {
  const instant = new Date(at)
  if (Number.isNaN(instant.getTime())) return null
  try {
    const localDay = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(instant)
    const sameDay = localDay === day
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

export function CalendarLocalTime({ at, day, locale, children }: CalendarLocalTimeProps) {
  const [local, setLocal] = React.useState<string | null>(null)
  React.useEffect(() => {
    // Después de hidratar: el primer pintado es igual que el del servidor.
    setLocal(localTimeLabel(at, day, locale))
  }, [at, day, locale])
  return (
    <time dateTime={at} data-calendar-time={local ? 'local' : 'madrid'} className="tabular-nums">
      {local ?? children}
    </time>
  )
}
