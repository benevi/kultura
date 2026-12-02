// ============================================================
// KULTURA — Mensajes por día (fase 8.5 C4, C9): grupos y rótulos con un
// «ahora» fijo (no dependen de la hora a la que corra el test).
// ============================================================

import { describe, it, expect } from 'vitest'
import { dayKey, groupByDay } from '@/components/chat/sala/messages-by-day'

/** Una fecha local (la del reloj de quien mira). */
const at = (y: number, m: number, d: number, h = 12, min = 0) => new Date(y, m - 1, d, h, min).toISOString()
const NOW = new Date(2026, 11, 2, 9, 30)

describe('groupByDay', () => {
  it('agrupa los seguidos del mismo día y rotula hoy, ayer y la fecha', () => {
    const msgs = [
      { id: 'a', created_at: at(2026, 11, 12, 20, 1) },
      { id: 'b', created_at: at(2026, 11, 12, 23, 59) },
      { id: 'c', created_at: at(2026, 12, 1, 0, 0) },
      { id: 'd', created_at: at(2026, 12, 2, 0, 1) },
      { id: 'e', created_at: at(2026, 12, 2, 9, 0) },
    ]
    const groups = groupByDay(msgs, 'es', NOW)
    expect(groups.map((g) => [g.key, g.relative, g.messages.map((m) => m.id)])).toEqual([
      ['2026-11-12', null, ['a', 'b']],
      ['2026-12-01', 'yesterday', ['c']],
      ['2026-12-02', 'today', ['d', 'e']],
    ])
    expect(groups[0].date).toBe('12 de noviembre')
  })

  it('con el año si no es este; en inglés, en inglés', () => {
    const [g] = groupByDay([{ created_at: at(2025, 1, 3) }], 'es', NOW)
    expect(g.date).toBe('3 de enero de 2025')
    expect(groupByDay([{ created_at: at(2026, 11, 12) }], 'en', NOW)[0].date).toBe('November 12')
  })

  it('ayer cruza el cambio de mes y de año', () => {
    const jan1 = new Date(2027, 0, 1, 8)
    const [g] = groupByDay([{ created_at: at(2026, 12, 31, 22) }], 'es', jan1)
    expect(g.relative).toBe('yesterday')
  })

  it('sin mensajes, sin grupos', () => {
    expect(groupByDay([], 'es', NOW)).toEqual([])
  })

  it('dayKey es el día local', () => {
    expect(dayKey(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05')
  })
})
