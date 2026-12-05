// ============================================================
// F-28 — Textos del calendario (es/en con los mensajes reales), secciones de
// la página y plantilla del correo (texto + HTML accesible y escapado).
// ============================================================

import { describe, it, expect } from 'vitest'
import { createTranslator } from 'next-intl'
import es from '../../../messages/es.json'
import en from '../../../messages/en.json'
import { dayHeading, describeEvent, eventTitle, languageName, laterHeading, sectionize, type CalendarT } from '@/lib/calendar/format'
import { addDays, compareEvents, dateInZone, isoWeek, isoWeekday, type CalendarEvent } from '@/lib/calendar/types'
import { buildWeeklyEmail, escapeHtml, WEEKLY_EMAIL_MAX_ITEMS } from '@/lib/email/weekly-template'
import { buildOptinEmail } from '@/lib/email/optin-template'
import { EMAIL_COLORS } from '@/lib/email/layout'
import { TODAY } from './fixtures'

const tEs = createTranslator({ locale: 'es', messages: es, namespace: 'calendar' }) as unknown as CalendarT
const tEn = createTranslator({ locale: 'en', messages: en, namespace: 'calendar' }) as unknown as CalendarT

function ev(over: Partial<CalendarEvent>): CalendarEvent {
  return {
    id: over.id ?? `${over.mediaId ?? 'tv_1'}:${over.kind ?? 'episode'}:${over.date ?? 'x'}`,
    mediaId: 'tv_1',
    type: 'tv',
    title: 'Serie',
    poster: null,
    status: 'in_progress',
    kind: 'episode',
    date: TODAY,
    precision: 'day',
    ...over,
  }
}

describe('fechas', () => {
  it('semana ISO y día de la semana', () => {
    expect(isoWeek('2026-12-14')).toBe('2026-W51')
    expect(isoWeek('2027-01-01')).toBe('2026-W53')
    expect(isoWeek('2026-01-01')).toBe('2026-W01')
    expect(isoWeekday('2026-12-14')).toBe(1)
    expect(isoWeekday('2026-12-20')).toBe(7)
  })
  it('día en Madrid (cambio de día y de hora)', () => {
    expect(dateInZone(new Date('2026-12-14T23:30:00Z'))).toBe('2026-12-15')
    expect(dateInZone(new Date('2026-07-01T22:30:00Z'))).toBe('2026-07-02')
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
  })
})

describe('describeEvent', () => {
  it.each([
    [ev({ season: 3, episode: 3, episodeName: 'Kilómetro cero' }), 'T3 · E3 · «Kilómetro cero»', 'S3 · E3 · “Kilómetro cero”'],
    [ev({ type: 'anime', episode: 1160, season: null, time: '10:30' }), 'Episodio 1160 · 10:30 (hora de Madrid)', 'Episode 1160 · 10:30 Madrid time'],
    [ev({ kind: 'season_premiere', season: 5 }), 'Estreno de la temporada 5', 'Season 5 premiere'],
    [ev({ kind: 'series_premiere' }), 'Estreno de la serie', 'Series premiere'],
    [ev({ kind: 'series_premiere', type: 'manga' }), 'Empieza a publicarse', 'Starts publishing'],
    [ev({ kind: 'theatrical', type: 'movie', region: 'ES' }), 'En cines en España', 'In theaters in Spain'],
    [ev({ kind: 'digital', type: 'movie', region: 'US' }), 'En digital en Estados Unidos', 'On digital in United States'],
    [ev({ kind: 'release', type: 'game' }), 'Lanzamiento', 'Release'],
    // Sin fechas para el país (K17): la general de TMDB se dice que no es la del país.
    [ev({ kind: 'release', type: 'movie' }), 'Estreno (sin fecha en tu país)', 'Release (no date in your country)'],
    [ev({ kind: 'chapter', type: 'manga', chapter: '1170' }), 'Capítulo 1170, ya disponible', 'Chapter 1170 is out'],
    [ev({ kind: 'chapter', type: 'manga', chapter: '1171', time: '16:00' }), 'Capítulo 1171 · 16:00 (hora de Madrid)', 'Chapter 1171 · 16:00 Madrid time'],
    // Capítulo en otro idioma (Q4): se dice cuál.
    [ev({ kind: 'chapter', type: 'manga', chapter: '1170', chapterLang: 'en' }), 'Capítulo 1170 en inglés, ya disponible', 'Chapter 1170 in English is out'],
    [
      ev({ kind: 'chapter', type: 'manga', chapter: '1171', time: '16:00', chapterLang: 'es-la' }),
      'Capítulo 1171 en español · 16:00 (hora de Madrid)',
      'Chapter 1171 in Spanish · 16:00 Madrid time',
    ],
  ])('%#', (event, esText, enText) => {
    expect(describeEvent(event, tEs, 'es')).toBe(esText)
    expect(describeEvent(event, tEn, 'en')).toBe(enText)
  })
})

describe('título de reserva e idioma', () => {
  it('sin título en el catálogo: «Sin título», nunca el id', () => {
    expect(eventTitle(ev({ title: '' }), tEs)).toBe('Sin título')
    expect(eventTitle(ev({ title: '  ' }), tEn)).toBe('Untitled')
    expect(eventTitle(ev({ title: 'Frieren' }), tEs)).toBe('Frieren')
  })
  it('nombre del idioma en el de quien lee', () => {
    expect(languageName('en', 'es')).toBe('inglés')
    expect(languageName('es-la', 'en')).toBe('Spanish')
  })
})

describe('cabeceras y secciones', () => {
  it('hoy, mañana, ayer y el resto con el día de la semana', () => {
    expect(dayHeading(TODAY, TODAY, tEs, 'es')).toBe('Hoy')
    expect(dayHeading('2026-12-15', TODAY, tEn, 'en')).toBe('Tomorrow')
    expect(dayHeading('2026-12-13', TODAY, tEs, 'es')).toBe('Ayer')
    expect(dayHeading('2026-12-17', TODAY, tEs, 'es')).toBe('jueves, 17 de diciembre')
    expect(dayHeading('2027-01-04', TODAY, tEs, 'es')).toBe('lunes, 4 de enero de 2027')
  })

  it('lo que no tiene día: mes, año o sin fecha', () => {
    expect(laterHeading(ev({ date: '2027-04-01', precision: 'month' }), tEs, 'es')).toBe('abril de 2027')
    expect(laterHeading(ev({ date: '2027-01-01', precision: 'year' }), tEn, 'en')).toBe('In 2027')
    expect(laterHeading(ev({ date: null, precision: 'tba' }), tEs, 'es')).toBe('Sin fecha anunciada')
  })

  it('sectionize: próximos por día, recién salido al revés y "más adelante" ordenado', () => {
    const events = [
      ev({ id: 'a', date: '2026-12-07' }),
      ev({ id: 'b', date: '2026-12-12' }),
      ev({ id: 'c', date: TODAY }),
      ev({ id: 'd', date: TODAY, title: 'Otra' }),
      ev({ id: 'e', date: '2026-12-20' }),
      ev({ id: 'f', date: null, precision: 'tba' }),
      ev({ id: 'g', date: '2027-01-01', precision: 'year' }),
      ev({ id: 'h', date: '2027-04-01', precision: 'month' }),
    ].sort(compareEvents)
    const s = sectionize(events, TODAY)
    expect(s.upcoming.map((g) => [g.day, g.events.length])).toEqual([[TODAY, 2], ['2026-12-20', 1]])
    expect(s.recent.map((g) => g.day)).toEqual(['2026-12-12', '2026-12-07'])
    expect(s.later.map((g) => g.events[0].id)).toEqual(['h', 'g', 'f'])
  })

  it('Cal0b: a igual día y hora, los «Sin título» al final', () => {
    const sorted = [ev({ id: 'x', title: '' }), ev({ id: 'z', title: 'Zeta' }), ev({ id: 'a', title: 'Alfa' })].sort(compareEvents)
    expect(sorted.map((e) => e.id)).toEqual(['a', 'z', 'x'])
  })
})

describe('correo semanal', () => {
  const base = {
    username: 'ana',
    events: [
      ev({ title: 'The Last of Us', season: 3, episode: 3, date: '2026-12-14' }),
      ev({ id: 'm', mediaId: 'movie_1', type: 'movie', kind: 'theatrical', region: 'ES', title: 'Vengadores', date: '2026-12-18' }),
    ],
    calendarUrl: 'https://kulturaapp.vercel.app/es/calendar',
    settingsUrl: 'https://kulturaapp.vercel.app/es/settings#email',
    unsubscribeUrl: 'https://kulturaapp.vercel.app/es/email/unsubscribe?t=v1.abc.def',
  }

  it('asunto con el recuento y texto plano con todo lo importante', () => {
    const mail = buildWeeklyEmail({ ...base, locale: 'es' })
    expect(mail.subject).toBe('Esta semana en KULTURA: 2 novedades')
    expect(mail.text).toContain('Hola, ana:')
    expect(mail.text).toContain('The Last of Us: T3 · E3')
    expect(mail.text).toContain('Vengadores: En cines en España')
    expect(mail.text).toContain(base.calendarUrl)
    expect(mail.text).toContain(`Darte de baja con un clic: ${base.unsubscribeUrl}`)
    expect(buildWeeklyEmail({ ...base, locale: 'en', events: base.events.slice(0, 1) }).subject).toBe('This week on KULTURA: 1 update')
  })

  it('Cal0b: sin título, «Sin título» también en el correo', () => {
    const mail = buildWeeklyEmail({ ...base, locale: 'es', events: [ev({ mediaId: 'anime_9', title: '', type: 'anime', episode: 4 })] })
    expect(mail.text).toContain('Sin título: Episodio 4')
    expect(mail.text).not.toContain('anime_9')
  })

  it('HTML accesible: idioma, maquetación con role=presentation, un h1 y sin imágenes remotas', () => {
    const { html } = buildWeeklyEmail({ ...base, locale: 'en' })
    expect(html).toMatch(/^<!doctype html>\n<html lang="en"[ >]/)
    expect(html.match(/<table/g)?.length).toBe(html.match(/<table role="presentation"/g)?.length)
    expect(html.match(/<h1/g)).toHaveLength(1)
    expect(html).not.toMatch(/<img|<script|url\(/i)
    expect(html).toContain('Open my calendar')
    expect(html).toContain('Unsubscribe')
  })

  it('títulos en otra escritura con su `lang` (A16, 3.1.2); el código se valida', () => {
    const mail = buildWeeklyEmail({
      ...base,
      locale: 'es',
      events: [
        ev({ id: 'a', title: '葬送のフリーレン', titleLang: 'ja' }),
        ev({ id: 'b', title: 'Serie', titleLang: 'es' }),
        ev({ id: 'c', title: 'Otra', titleLang: 'x"><script>' }),
        ev({ id: 'd', title: '', titleLang: 'ko' }),
      ],
    })
    expect(mail.html).toContain('<strong lang="ja" dir="auto">葬送のフリーレン</strong>')
    expect(mail.html).toContain('<strong dir="auto">Serie</strong>')
    expect(mail.html).toContain('<strong dir="auto">Otra</strong>')
    expect(mail.html).not.toContain('lang="ko"')
  })

  it('pie con las fuentes y Privacidad · Aviso legal (A25)', () => {
    const mail = buildWeeklyEmail({ ...base, locale: 'es' })
    expect(mail.text).toContain('Datos: TMDB, RAWG (https://rawg.io), AniList y MangaDex.')
    expect(mail.text).toContain(es.legal.tmdbNotice)
    expect(mail.text).toContain('https://kulturaapp.vercel.app/es/privacy')
    expect(mail.html).toContain('<a href="https://rawg.io"')
    expect(mail.html).toContain('href="https://kulturaapp.vercel.app/es/legal"')
    expect(mail.html).toContain(`>${es.email.footer.privacy}</a>`)
  })

  it('el pie usa la URL de la web, con su ruta si la tiene', () => {
    const mail = buildWeeklyEmail({ ...base, locale: 'en', siteUrl: 'https://x.test/app/' })
    expect(mail.text).toContain('https://x.test/app/en/privacy')
    expect(mail.html).toContain('href="https://x.test/app/en/legal"')
  })

  it('escapa lo que viene de fuera (títulos y nombre) y quita saltos de línea', () => {
    const evil = ev({ title: '<img src=x onerror=alert(1)>\r\nBcc: x@y', season: 1, episode: 1 })
    const mail = buildWeeklyEmail({ ...base, locale: 'es', username: '"><script>', events: [evil] })
    expect(mail.html).not.toContain('<img src=x')
    expect(mail.html).not.toContain('<script>')
    expect(mail.html).toContain('&lt;img src=x onerror=alert(1)&gt; Bcc: x@y')
    expect(mail.text).not.toMatch(/\r|\nBcc/)
    expect(escapeHtml(`a&"'<>`)).toBe('a&amp;&quot;&#39;&lt;&gt;')
  })

  it(`como mucho ${WEEKLY_EMAIL_MAX_ITEMS} líneas y "y N más"`, () => {
    const many = Array.from({ length: WEEKLY_EMAIL_MAX_ITEMS + 3 }, (_, i) => ev({ id: `x${i}`, title: `T${i}` }))
    const mail = buildWeeklyEmail({ ...base, locale: 'es', events: many })
    expect(mail.text.match(/^· /gm)).toHaveLength(WEEKLY_EMAIL_MAX_ITEMS)
    expect(mail.text).toContain('Y 3 más en tu calendario.')
    expect(mail.subject).toBe(`Esta semana en KULTURA: ${WEEKLY_EMAIL_MAX_ITEMS + 3} novedades`)
  })
})

// Av4: estética «Sala» en los correos. Lo que se mide aquí es el HTML tal
// cual sale (estilos en línea); axe y medidas en el navegador, en
// `tests/e2e/a11y/correo-html.spec.ts`.
describe('correos con la estética «Sala» (Av4)', () => {
  const C = EMAIL_COLORS
  const weekly = buildWeeklyEmail({
    locale: 'es',
    username: 'ana',
    events: [ev({ title: 'The Last of Us', season: 3, episode: 3 })],
    calendarUrl: 'https://k.test/es/calendar',
    settingsUrl: 'https://k.test/es/settings#email',
    unsubscribeUrl: 'https://k.test/es/email/unsubscribe?t=x',
  }).html
  const optin = buildOptinEmail({ locale: 'en', username: 'ana', confirmUrl: 'https://k.test/en/email/confirm?t=x' }).html
  const changed = buildOptinEmail({ locale: 'es', username: 'ana', confirmUrl: 'https://k.test/es/email/confirm?t=x', reason: 'email_changed' }).html

  /** Contraste WCAG entre dos colores `#rrggbb`. */
  function contrast(a: string, b: string): number {
    const lum = (hex: string) => {
      const [r, g, bl] = [1, 3, 5].map((i) => {
        const v = parseInt(hex.slice(i, i + 2), 16) / 255
        return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
      })
      return 0.2126 * r + 0.7152 * g + 0.0722 * bl
    }
    const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m)
    return (x + 0.05) / (y + 0.05)
  }

  it.each([
    ['semanal', weekly],
    ['confirmación', optin],
    ['dirección nueva', changed],
  ])('%s: solo colores de la paleta, tarjeta y botón sin radio, color-scheme claro', (_, html) => {
    const used = new Set(html.match(/#[0-9a-f]{6}\b/gi)?.map((c) => c.toLowerCase()))
    expect([...used].sort()).toEqual(Object.values(C).filter((c) => used.has(c)).sort())
    expect([...used]).toEqual(expect.arrayContaining([C.background, C.card, C.ink, C.secondary]))
    expect(html).not.toMatch(/border-radius/)
    expect(html).toContain('<meta name="color-scheme" content="light">')
    expect(html).toContain('<meta name="supported-color-schemes" content="light">')
    expect(html).toMatch(/<html lang="(es|en)" style="color-scheme:light">/)
    expect(html).toContain(`<body style="margin:0;padding:0;background:${C.background};color:${C.ink};`)
    expect(html).toContain(`max-width:600px;background:${C.card}"`)
    expect(html.match(/<h1/g)).toHaveLength(1)
    expect(html.match(/<table/g)?.length).toBe(html.match(/<table role="presentation"/g)?.length)
    expect(html).not.toMatch(/<img|<script|<style|url\(/i)
  })

  it('botón: rectángulo de tinta de 48 px (14 + 20 + 14) con el texto en el color de la tarjeta', () => {
    for (const html of [weekly, optin, changed]) {
      // Outlook de escritorio: el relleno y el fondo también en la celda.
      expect(html).toContain(`<td bgcolor="${C.ink}" style="background:${C.ink};mso-padding-alt:14px 24px"><a href=`)
      const button = html.match(/<a href="[^"]+" style="([^"]+)">(Ver mi calendario|Confirm and turn on|Confirmar y activar)<\/a>/)
      expect(button?.[1]).toBe(`display:inline-block;padding:14px 24px;background:${C.ink};color:${C.card};font-size:16px;line-height:20px;font-weight:700;text-decoration:none`)
    }
  })

  it('pie a 14 px en el color secundario, enlaces de tinta subrayados y «·» oculto al lector', () => {
    for (const html of [weekly, optin]) {
      expect(html).toContain(`<td style="padding:16px 24px;font-size:14px;line-height:20px;color:${C.secondary}">`)
      expect(html).toContain('</a> <span aria-hidden="true">·</span> <a href')
      expect(html).not.toMatch(/<\/a> · <a/)
      expect(html).toMatch(new RegExp(`<a href="[^"]+/privacy" style="color:${C.ink};text-decoration:underline;display:inline-block;padding:4px 0">`))
      expect(html).not.toMatch(/font-size:13px/)
    }
  })

  it('cada texto, sobre su fondo, pasa 4,5:1 (1.4.3); el subrayado distingue los enlaces del pie', () => {
    expect(contrast(C.ink, C.card)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(C.secondary, C.card)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(C.ink, C.background)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(C.secondary, C.background)).toBeGreaterThanOrEqual(4.5)
    // Texto del botón (color de la tarjeta) sobre la tinta.
    expect(contrast(C.card, C.ink)).toBeGreaterThanOrEqual(4.5)
    // Tinta y secundaria se parecen (< 3:1): por eso los enlaces del pie van subrayados.
    expect(contrast(C.ink, C.secondary)).toBeLessThan(3)
  })

  it('se mantiene lo aprobado en Av0e: pie sin logo de TMDB y baja con un clic', () => {
    expect(weekly).toContain(es.legal.tmdbNotice)
    expect(weekly).toContain('href="https://k.test/es/email/unsubscribe?t=x"')
    expect(weekly).toContain(`>${es.email.weekly.unsubscribe}</a>`)
    expect(changed).toContain(es.email.optin.bodyNewAddress.replace(/'/g, '&#39;'))
    for (const html of [weekly, optin, changed]) expect(html).not.toMatch(/tmdb\.org|themoviedb/i)
  })
})
