// ============================================================
// KULTURA — «Visto» / «Leído» desde el calendario (fase 8.5 Cal5)
// Qué filas lo llevan, una por título (la última que ha salido), cuándo el
// progreso guardado ya llega y qué se guarda al marcar.
// ============================================================

import { describe, it, expect, vi } from 'vitest'
import { aired, alreadyThere, markedProgress, markTarget, markTargets, ownFields, readMarkProgress, skippedFrom } from '@/lib/calendar/mark-seen'
import type { CalendarEvent } from '@/lib/calendar/types'

const TODAY = '2026-12-14'
// 14 de diciembre, 20:00 en Madrid (19:00 UTC).
const NOW = new Date('2026-12-14T19:00:00Z')
function ev(over: Partial<CalendarEvent>): CalendarEvent {
  return {
    id: `${over.mediaId ?? 'tv_1'}:${over.kind ?? 'episode'}:${over.date ?? TODAY}:${over.episode ?? over.chapter ?? ''}`,
    mediaId: 'tv_1',
    type: 'tv',
    title: 'Serie',
    poster: null,
    status: 'in_progress',
    kind: 'episode',
    date: TODAY,
    precision: 'day',
    season: 2,
    episode: 5,
    ...over,
  }
}

describe('markTarget', () => {
  it('serie en curso con episodio de hoy o de la última semana: «Visto» con temporada y episodio', () => {
    expect(markTarget(ev({}), TODAY)).toEqual({ mediaId: 'tv_1', mediaType: 'tv', verb: 'seen', patch: { season: 2, episode: 5 } })
    expect(markTarget(ev({ date: '2026-12-07' }), TODAY)?.patch).toEqual({ season: 2, episode: 5 })
    expect(markTarget(ev({ kind: 'season_premiere', season: 3, episode: 1 }), TODAY)?.patch).toEqual({ season: 3, episode: 1 })
  })

  it('anime: solo el episodio; manga: «Leído» con el capítulo (con decimales)', () => {
    expect(markTarget(ev({ mediaId: 'anime_al-1', type: 'anime', season: null, episode: 12 }), TODAY)).toEqual({
      mediaId: 'anime_al-1',
      mediaType: 'anime',
      verb: 'seen',
      patch: { episode: 12 },
    })
    expect(markTarget(ev({ mediaId: 'manga_x', type: 'manga', kind: 'chapter', chapter: '1170.5' }), TODAY)).toEqual({
      mediaId: 'manga_x',
      mediaType: 'manga',
      verb: 'read',
      patch: { chapter: 1170.5 },
    })
  })

  it('sin botón: pendiente, futuro, de hace más de una semana, sin día o sin número', () => {
    expect(markTarget(ev({ status: 'pending' }), TODAY)).toBeNull()
    expect(markTarget(ev({ date: '2026-12-15' }), TODAY)).toBeNull()
    expect(markTarget(ev({ date: '2026-12-06' }), TODAY)).toBeNull()
    expect(markTarget(ev({ precision: 'month', date: '2026-12-01' }), TODAY)).toBeNull()
    expect(markTarget(ev({ episode: null }), TODAY)).toBeNull()
    expect(markTarget(ev({ season: null }), TODAY)).toBeNull()
    expect(markTarget(ev({ type: 'manga', kind: 'chapter', chapter: 'extra' }), TODAY)).toBeNull()
    expect(markTarget(ev({ type: 'movie', kind: 'theatrical' }), TODAY)).toBeNull()
    expect(markTarget(ev({ kind: 'season_finale' as CalendarEvent['kind'] }), TODAY)).toBeNull()
  })
})

describe('markTargets', () => {
  it('uno por título: el último que ha salido (no se retrocede marcando el de ayer)', () => {
    const ayer = ev({ date: '2026-12-13', episode: 4 })
    const hoy = ev({ episode: 5 })
    const otro = ev({ mediaId: 'tv_2', date: '2026-12-10', episode: 1 })
    const m = markTargets([ayer, hoy, otro], TODAY, NOW)
    expect([...m.keys()].sort()).toEqual([hoy.id, otro.id].sort())
  })

  it('el mismo día, el de número mayor', () => {
    const e7 = ev({ episode: 7 })
    const e8 = ev({ episode: 8 })
    expect([...markTargets([e8, e7], TODAY, NOW).keys()]).toEqual([e8.id])
  })
})

describe('solo lo ya emitido (Cal5b)', () => {
  it('con instante: cuando ha pasado; con solo la hora de Madrid, con la de Madrid; sin hora, desde el día', () => {
    expect(aired(ev({ time: '19:30', at: '2026-12-14T18:30:00Z' }), NOW)).toBe(true)
    expect(aired(ev({ time: '23:30', at: '2026-12-14T22:30:00Z' }), NOW)).toBe(false)
    expect(aired(ev({ time: '19:59' }), NOW)).toBe(true)
    expect(aired(ev({ time: '20:01' }), NOW)).toBe(false)
    expect(aired(ev({ date: '2026-12-13', time: '23:30' }), NOW)).toBe(true)
    expect(aired(ev({}), NOW)).toBe(true)
    // Un instante ilegible: vale la hora de Madrid.
    expect(aired(ev({ time: '20:01', at: 'mañana' }), NOW)).toBe(false)
  })

  it('el de hoy que aún no ha salido no lleva botón: lo lleva el anterior del mismo título', () => {
    const ayer = ev({ mediaId: 'anime_1', type: 'anime', season: null, date: '2026-12-13', episode: 11, time: '23:30', at: '2026-12-13T22:30:00Z' })
    const hoy = ev({ mediaId: 'anime_1', type: 'anime', season: null, episode: 12, time: '23:30', at: '2026-12-14T22:30:00Z' })
    expect(markTarget(hoy, TODAY, NOW)).toBeNull()
    expect(markTarget(hoy, TODAY)).not.toBeNull()
    expect([...markTargets([ayer, hoy], TODAY, NOW).keys()]).toEqual([ayer.id])
  })
})

describe('skippedFrom (Cal5b)', () => {
  const tv = markTarget(ev({ season: 2, episode: 5 }), TODAY)!
  it('el siguiente, un estreno de temporada o sin progreso: no salta', () => {
    expect(skippedFrom(tv, { season: 2, episode: 4 })).toBeNull()
    expect(skippedFrom(tv, null)).toBeNull()
    const premiere = markTarget(ev({ season: 3, episode: 1 }), TODAY)!
    expect(skippedFrom(premiere, { season: 2, episode: 8 })).toBeNull()
    const manga = markTarget(ev({ type: 'manga', kind: 'chapter', chapter: '100.5' }), TODAY)!
    expect(skippedFrom(manga, { chapter: 100 })).toBeNull()
    // En décimas: 7,3 → 8,3 es el siguiente (la resta en coma flotante da algo más de 1).
    const decimal = markTarget(ev({ type: 'manga', kind: 'chapter', chapter: '8.3' }), TODAY)!
    expect(skippedFrom(decimal, { chapter: 7.3 })).toBeNull()
    // Lo guardado en 0 no es haber empezado.
    expect(skippedFrom(manga, { chapter: 0 })).toBeNull()
  })
  it('saltar episodios, capítulos o una temporada entera: devuelve lo de antes', () => {
    expect(skippedFrom(tv, { season: 2, episode: 2 })).toEqual({ season: 2, episode: 2 })
    expect(skippedFrom(tv, { season: 1, episode: 8 })).toEqual({ season: 1, episode: 8 })
    const premiere = markTarget(ev({ season: 3, episode: 1 }), TODAY)!
    expect(skippedFrom(premiere, { season: 1, episode: 8 })).toEqual({ season: 1, episode: 8 })
    const anime = markTarget(ev({ type: 'anime', season: null, episode: 12 }), TODAY)!
    expect(skippedFrom(anime, { episode: 9 })).toEqual({ episode: 9 })
  })
})

describe('alreadyThere y markedProgress', () => {
  const tv = markTarget(ev({}), TODAY)!
  it('lo guardado ya llega: no se ofrece', () => {
    expect(alreadyThere(tv, null)).toBe(false)
    expect(alreadyThere(tv, { season: 2, episode: 4 })).toBe(false)
    expect(alreadyThere(tv, { season: 2, episode: 5 })).toBe(true)
    expect(alreadyThere(tv, { season: 3, episode: 1 })).toBe(true)
    expect(alreadyThere(tv, { season: 1, episode: 20 })).toBe(false)
    const manga = markTarget(ev({ type: 'manga', kind: 'chapter', chapter: '100' }), TODAY)!
    expect(alreadyThere(manga, { chapter: 100 })).toBe(true)
    expect(alreadyThere(manga, { chapter: 99.5, volume: 10 })).toBe(false)
  })

  it('al marcar se conserva el resto de lo guardado (total, volumen)', () => {
    expect(markedProgress(tv, { season: 2, episode: 1, total: 10 })).toEqual({ season: 2, episode: 5, total: 10 })
    expect(markedProgress(tv, null)).toEqual({ season: 2, episode: 5 })
    // Un anime con la temporada vieja (del jsonb antiguo): el POST la rechazaría.
    const anime = markTarget(ev({ type: 'anime', season: null, episode: 12 }), TODAY)!
    expect(markedProgress(anime, { season: 1, episode: 11, total: 24 })).toEqual({ episode: 12, total: 24 })
    expect(ownFields('anime', { season: 1, episode: 11 })).toEqual({ episode: 11 })
    expect(ownFields('anime', { season: 1 })).toBeNull()
    // Otra temporada: el total era el de la anterior.
    expect(markedProgress(tv, { season: 1, episode: 10, total: 10 })).toEqual({ season: 2, episode: 5 })
  })
})

describe('readMarkProgress', () => {
  it('una consulta con las columnas de progreso de esos títulos', async () => {
    const calls: unknown[][] = []
    const q = {
      select: (...a: unknown[]) => (calls.push(['select', ...a]), q),
      eq: (...a: unknown[]) => (calls.push(['eq', ...a]), q),
      in: async (...a: unknown[]) => {
        calls.push(['in', ...a])
        return { data: [{ media_id: 'tv_1', progress_season: 2, progress_episode: '4', progress_total: 10 }], error: null }
      },
    }
    const from = vi.fn(() => q)
    const out = await readMarkProgress({ from } as never, 'u1', ['tv_1', 'tv_2'])
    expect(from).toHaveBeenCalledWith('user_media')
    expect(calls).toContainEqual(['eq', 'user_id', 'u1'])
    expect(calls).toContainEqual(['in', 'media_id', ['tv_1', 'tv_2']])
    expect(out.get('tv_1')).toEqual({ season: 2, episode: 4, total: 10 })
    expect(out.has('tv_2')).toBe(false)
  })

  it('sin títulos no consulta', async () => {
    const from = vi.fn()
    expect((await readMarkProgress({ from } as never, 'u1', [])).size).toBe(0)
    expect(from).not.toHaveBeenCalled()
  })
})
