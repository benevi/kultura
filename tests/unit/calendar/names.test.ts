// ============================================================
// Fase 8.5 Cal2 — Calendario: idioma del título y título original (K10,
// biblia §3), desde la misma respuesta del proveedor que da las fechas.
// ============================================================

import { describe, it, expect } from 'vitest'
import { calendarNames } from '@/lib/calendar/names'
import { parseAniList, parseMangaDexFeed, parseTmdbMovie, parseTmdbTv } from '@/lib/calendar/sources'
import { WINDOW, candidate, mangadexFeed, tmdbMovieUpcoming, tmdbTvReturning } from '../calendar-email/fixtures'

describe('calendarNames', () => {
  it('título traducido con nativo de AniList: el original en japonés debajo, el título sin lang', () => {
    expect(calendarNames({ type: 'anime', title: 'Frieren' }, { originalTitle: 'Sousou no Frieren', nativeTitle: '葬送のフリーレン' }, 'es')).toEqual({
      originalTitle: { text: '葬送のフリーレン', lang: 'ja' },
    })
  })

  it('el título que se enseña es el nativo: lang ja y sin repetir el original', () => {
    expect(calendarNames({ type: 'anime', title: '葬送のフリーレン' }, { originalTitle: 'Sousou no Frieren', nativeTitle: '葬送のフリーレン' }, 'es')).toEqual({
      titleLang: 'ja',
    })
  })

  it('el título que se enseña es el romaji: sin lang (la voz japonesa lo leería letra a letra) y el nativo debajo', () => {
    expect(calendarNames({ type: 'anime', title: 'Sousou no Frieren' }, { originalTitle: 'Sousou no Frieren', nativeTitle: '葬送のフリーレン' }, 'es')).toEqual({
      originalTitle: { text: '葬送のフリーレン', lang: 'ja' },
    })
  })

  it('manhwa de AniList (nativo en hangul): el original debajo en coreano, el romaji sin lang', () => {
    expect(calendarNames({ type: 'manga', title: 'Na Honjaman Level Up' }, { originalTitle: 'Na Honjaman Level Up', nativeTitle: '나 혼자만 레벨업' }, 'es')).toEqual({
      originalTitle: { text: '나 혼자만 레벨업', lang: 'ko' },
    })
  })

  it('donghua de AniList (nativo solo con han, país CN): el original debajo en chino, no en japonés', () => {
    expect(
      calendarNames({ type: 'anime', title: 'Link Click' }, { originalTitle: 'Shiguang Dailiren', nativeTitle: '时光代理人', countryOfOrigin: 'CN' }, 'es')
    ).toEqual({ originalTitle: { text: '时光代理人', lang: 'zh' } })
    expect(
      calendarNames({ type: 'anime', title: '时光代理人' }, { originalTitle: 'Shiguang Dailiren', nativeTitle: '时光代理人', countryOfOrigin: 'CN' }, 'es')
    ).toEqual({ titleLang: 'zh' })
  })

  it('TMDB: el título es el original en coreano (idioma declarado)', () => {
    expect(calendarNames({ type: 'tv', title: '오징어 게임' }, { originalTitle: '오징어 게임', originalLanguage: 'ko' }, 'es')).toEqual({ titleLang: 'ko' })
  })

  it('TMDB: título traducido, original debajo con su idioma', () => {
    expect(calendarNames({ type: 'movie', title: 'Parásitos' }, { originalTitle: '기생충', originalLanguage: 'ko' }, 'es')).toEqual({
      originalTitle: { text: '기생충', lang: 'ko' },
    })
  })

  it('el original en el idioma de la página no lleva lang (inglés en /en)', () => {
    expect(calendarNames({ type: 'tv', title: 'Severance' }, { originalTitle: 'Severance', originalLanguage: 'en' }, 'en')).toEqual({})
    expect(calendarNames({ type: 'tv', title: 'Severance' }, { originalTitle: 'Severance', originalLanguage: 'en' }, 'es')).toEqual({ titleLang: 'en' })
  })

  it('sin título («Sin título») o sin datos del proveedor: nada', () => {
    expect(calendarNames({ type: 'anime', title: '' }, { nativeTitle: '葬送のフリーレン' }, 'es')).toEqual({})
    expect(calendarNames({ type: 'game', title: 'Hollow Knight: Silksong' }, {}, 'es')).toEqual({})
  })

  it('sin datos, pero la escritura no deja dudas (kana): lang ja', () => {
    expect(calendarNames({ type: 'manga', title: 'チェンソーマン' }, {}, 'es')).toEqual({ titleLang: 'ja' })
  })
})

describe('los parse* añaden nombres e instante', () => {
  it('TMDB series: original_name y original_language', () => {
    const raw = { ...tmdbTvReturning, original_name: '기묘한 이야기', original_language: 'ko' }
    const events = parseTmdbTv(candidate('tv_66732', 'in_progress', 'Stranger Things'), raw, WINDOW)
    expect(events.length).toBeGreaterThan(0)
    for (const e of events) expect(e.originalTitle).toEqual({ text: '기묘한 이야기', lang: 'ko' })
  })

  it('TMDB películas: original_title', () => {
    const raw = { ...tmdbMovieUpcoming, original_title: '千と千尋の神隠し', original_language: 'ja' }
    const [e] = parseTmdbMovie(candidate('movie_129', 'pending', 'El viaje de Chihiro'), raw, WINDOW)
    expect(e.originalTitle).toEqual({ text: '千と千尋の神隠し', lang: 'ja' })
    expect(e.titleLang).toBeUndefined()
  })

  it('AniList: título nativo y el instante del episodio', () => {
    const raw = {
      id: 21,
      title: { romaji: 'One Piece', native: 'ONE PIECE' },
      status: 'RELEASING',
      nextAiringEpisode: { airingAt: 1797759000, episode: 1160 },
    }
    const [e] = parseAniList(candidate('anime_al-21', 'in_progress', 'One Piece'), raw, WINDOW)
    expect(e).toMatchObject({ time: '10:30', at: '2026-12-20T09:30:00.000Z', originalTitle: { text: 'ONE PIECE', lang: null } })
    expect(e.titleLang).toBeUndefined()
  })

  it('MangaDex: el instante solo en el capítulo que aún no ha salido', () => {
    const events = parseMangaDexFeed(candidate('manga_a1c7c817-4e59-43b7-9365-09675a149a6f'), mangadexFeed, WINDOW)
    expect(events.length).toBeGreaterThan(0)
    for (const e of events) {
      if (e.time) expect(e.at).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:00\.000Z$/)
      else expect(e.at ?? null).toBeNull()
    }
  })
})
