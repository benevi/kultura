// ============================================================
// KULTURA — Por día (fase 8.5 C4, C9; genérico desde Av1): puro, sin React.
// Los elementos llegan en orden (mensajes del chat, avisos…); se agrupan por
// día y cada grupo lleva su rótulo: «hoy», «ayer» o la fecha («12 de
// noviembre»; con el año si no es este).
// - Sin zona: el día del reloj de quien mira (el chat, que agrupa en el
//   navegador).
// - Con `timeZone`: el día de esa zona, igual en el servidor y en el
//   navegador (Avisos se pinta en el servidor: sin zona fija, un aviso de
//   las 00:30 caería en otro día al hidratar).
// ============================================================

import { dateLocale } from '@/lib/utils/date-locale'

export interface DayGroup<M> {
  /** `AAAA-MM-DD` del día: la clave del grupo. */
  key: string
  /** `hoy`, `ayer` o `null` (entonces, `date`). */
  relative: 'today' | 'yesterday' | null
  /** La fecha escrita («12 de noviembre», «3 de enero de 2025»). */
  date: string
  /** Los elementos de ese día (mensajes, avisos…), en el orden de llegada. */
  messages: M[]
}

/** El día local de una fecha, como clave `AAAA-MM-DD`. */
export function dayKey(date: Date): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

/** El día de una fecha en una zona (`Europe/Madrid`), como clave `AAAA-MM-DD`. */
export function dayKeyIn(date: Date, timeZone: string): string {
  // Por partes y no con el texto formateado: el orden y los separadores de
  // un idioma pueden cambiar entre motores.
  const parts = new Intl.DateTimeFormat('en-US', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(date)
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === type)?.value ?? ''
  return `${part('year')}-${part('month')}-${part('day')}`
}

/** La clave del día anterior (cruza meses, años y cambios de hora). */
function previousKey(key: string): string {
  const [y, m, d] = key.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d - 1)).toISOString().slice(0, 10)
}

export interface GroupByDayOptions<M> {
  locale: string
  now?: Date
  /** Sin zona, la del reloj de quien mira. */
  timeZone?: string
  /** De dónde sale la fecha de cada elemento (ISO). */
  dateOf: (item: M) => string
}

export function groupItemsByDay<M>(items: M[], { locale, now = new Date(), timeZone, dateOf }: GroupByDayOptions<M>): DayGroup<M>[] {
  const keyOf = (d: Date) => (timeZone ? dayKeyIn(d, timeZone) : dayKey(d))
  const today = keyOf(now)
  const yesterday = previousKey(today)
  const thisYear = today.slice(0, 4)
  const sameYear = new Intl.DateTimeFormat(dateLocale(locale), { day: 'numeric', month: 'long', timeZone })
  const otherYear = new Intl.DateTimeFormat(dateLocale(locale), { day: 'numeric', month: 'long', year: 'numeric', timeZone })

  const groups: DayGroup<M>[] = []
  for (const item of items) {
    const when = new Date(dateOf(item))
    const key = keyOf(when)
    const last = groups[groups.length - 1]
    if (last && last.key === key) {
      last.messages.push(item)
      continue
    }
    groups.push({
      key,
      relative: key === today ? 'today' : key === yesterday ? 'yesterday' : null,
      date: (key.slice(0, 4) === thisYear ? sameYear : otherYear).format(when),
      messages: [item],
    })
  }
  return groups
}

/** Los mensajes del chat, por el día del reloj de quien mira. */
export function groupByDay<M extends { created_at: string }>(messages: M[], locale: string, now = new Date()): DayGroup<M>[] {
  return groupItemsByDay(messages, { locale, now, dateOf: (m) => m.created_at })
}
