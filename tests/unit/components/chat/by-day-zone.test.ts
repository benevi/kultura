// ============================================================
// KULTURA — Agrupar por día en una zona fija (fase 8.5 Av1): lo que usa
// Avisos en «Sala». El día es el de Madrid sea cual sea el reloj del
// servidor o del navegador (sin zona, el chat sigue con el reloj local:
// messages-by-day.test.ts).
// ============================================================

import { describe, it, expect } from 'vitest'
import { dayKeyIn, groupItemsByDay } from '@/components/chat/sala/messages-by-day'

const MADRID = 'Europe/Madrid'
const item = (id: string, createdAt: string) => ({ id, createdAt })
const opts = (now: string, locale = 'es') => ({ locale, now: new Date(now), timeZone: MADRID, dateOf: (i: { createdAt: string }) => i.createdAt })

describe('dayKeyIn', () => {
  it('el día de Madrid, no el UTC', () => {
    // 23:30 UTC del 13 son las 00:30 del 14 en Madrid (invierno, UTC+1).
    expect(dayKeyIn(new Date('2026-12-13T23:30:00Z'), MADRID)).toBe('2026-12-14')
    expect(dayKeyIn(new Date('2026-12-13T22:59:00Z'), MADRID)).toBe('2026-12-13')
    // En verano, UTC+2.
    expect(dayKeyIn(new Date('2026-07-01T22:30:00Z'), MADRID)).toBe('2026-07-02')
  })
})

describe('groupItemsByDay con zona', () => {
  it('avisos más recientes primero: hoy, ayer y la fecha, con su orden', () => {
    const groups = groupItemsByDay(
      [
        item('a', '2026-12-14T11:00:00Z'),
        item('b', '2026-12-13T23:30:00Z'), // 00:30 del 14 en Madrid: hoy
        item('c', '2026-12-13T10:00:00Z'),
        item('d', '2026-12-01T10:00:00Z'),
        item('e', '2026-12-01T08:00:00Z'),
      ],
      opts('2026-12-14T12:00:00Z'),
    )
    expect(groups.map((g) => [g.key, g.relative, g.messages.map((m) => m.id)])).toEqual([
      ['2026-12-14', 'today', ['a', 'b']],
      ['2026-12-13', 'yesterday', ['c']],
      ['2026-12-01', null, ['d', 'e']],
    ])
    expect(groups[2].date).toBe('1 de diciembre')
  })

  it('la fecha escrita es la del día de Madrid y lleva el año si no es este', () => {
    const [g] = groupItemsByDay([item('a', '2025-12-31T23:30:00Z')], opts('2026-12-14T12:00:00Z'))
    // 00:30 del 1 de enero de 2026 en Madrid.
    expect(g.key).toBe('2026-01-01')
    expect(g.date).toBe('1 de enero')
    const [old] = groupItemsByDay([item('a', '2025-03-03T10:00:00Z')], opts('2026-12-14T12:00:00Z', 'en'))
    expect(old.date).toBe('March 3, 2025')
  })

  it('«ayer» cruza el año y el cambio de hora', () => {
    expect(groupItemsByDay([item('a', '2026-12-31T20:00:00Z')], opts('2027-01-01T08:00:00Z'))[0].relative).toBe('yesterday')
    // 29 de marzo de 2026 (el día de 23 horas en Madrid): «ahora» es la 00:30 del 30.
    expect(groupItemsByDay([item('a', '2026-03-29T00:30:00Z')], opts('2026-03-29T22:30:00Z'))[0].relative).toBe('yesterday')
  })

  it('sin avisos, sin grupos', () => {
    expect(groupItemsByDay([], opts('2026-12-14T12:00:00Z'))).toEqual([])
  })
})
