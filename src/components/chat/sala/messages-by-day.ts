// ============================================================
// KULTURA — Mensajes por día (fase 8.5 C4, C9): puro, sin React.
// Los mensajes llegan en orden; se agrupan por el día del reloj de quien
// mira y cada grupo lleva su rótulo: «hoy», «ayer» o la fecha («12 de
// noviembre»; con el año si no es este).
// ============================================================

export interface DayGroup<M> {
  /** `AAAA-MM-DD` del día local: la clave del grupo. */
  key: string
  /** `hoy`, `ayer` o `null` (entonces, `date`). */
  relative: 'today' | 'yesterday' | null
  /** La fecha escrita («12 de noviembre», «3 de enero de 2025»). */
  date: string
  messages: M[]
}

/** El día local de una fecha, como clave `AAAA-MM-DD`. */
export function dayKey(date: Date): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function groupByDay<M extends { created_at: string }>(messages: M[], locale: string, now = new Date()): DayGroup<M>[] {
  const today = dayKey(now)
  const ayer = new Date(now)
  ayer.setDate(ayer.getDate() - 1)
  const yesterday = dayKey(ayer)
  const sameYear = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'long' })
  const otherYear = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'long', year: 'numeric' })

  const groups: DayGroup<M>[] = []
  for (const message of messages) {
    const when = new Date(message.created_at)
    const key = dayKey(when)
    const last = groups[groups.length - 1]
    if (last && last.key === key) {
      last.messages.push(message)
      continue
    }
    groups.push({
      key,
      relative: key === today ? 'today' : key === yesterday ? 'yesterday' : null,
      date: (when.getFullYear() === now.getFullYear() ? sameYear : otherYear).format(when),
      messages: [message],
    })
  }
  return groups
}
