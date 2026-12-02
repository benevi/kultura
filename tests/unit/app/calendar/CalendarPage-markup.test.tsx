// ============================================================
// KULTURA — /calendar: HTML de la página (caracterización, fase 8.5 Cal1).
//
// Fija lo que pinta hoy `/calendar` en el servidor (cada estado y el
// esqueleto de `loading.tsx`) para que la bandera `SALA_CALENDARIO` apagada
// lo deje EXACTAMENTE igual. La instantánea se sacó antes de tocar la página:
// si cambia, algo de «Sala» se ha colado.
// ============================================================

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import type { ReactElement } from 'react'
import type { CalendarEvent, CalendarResult } from '@/lib/calendar/types'

const h = vi.hoisted(() => ({
  user: { id: 'u1', email: 'ana@example.com', email_confirmed_at: '2026-12-01T00:00:00Z', app_metadata: {} } as {
    id: string
    email: string
    email_confirmed_at: string | null
    app_metadata: Record<string, unknown>
  } | null,
  calendar: vi.fn(),
  pref: vi.fn(),
  lastEvent: vi.fn(),
}))

vi.mock('next-intl/server', () => ({
  getTranslations: async (ns: string) => {
    const t = (key: string, values?: Record<string, unknown>) =>
      `${ns}.${key}${values ? `(${Object.values(values).join(',')})` : ''}`
    return t
  },
}))
vi.mock('next/navigation', () => ({ redirect: vi.fn((to: string) => { throw new Error(`redirect:${to}`) }) }))
vi.mock('next/server', async (orig) => ({ ...(await orig<typeof import('next/server')>()), after: vi.fn() }))
vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({ auth: { getUser: async () => ({ data: { user: h.user }, error: null }) } }),
}))
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: () => ({}) }))
vi.mock('@/lib/calendar/data', () => ({ getUserCalendar: h.calendar }))
vi.mock('@/lib/email/preferences', async (orig) => ({
  ...(await orig<typeof import('@/lib/email/preferences')>()),
  readWeeklyEmailPreference: h.pref,
  readLastConsentEvent: h.lastEvent,
}))
vi.mock('@/lib/logger', () => ({ createLogger: () => ({ error: vi.fn(), warn: vi.fn(), info: vi.fn() }) }))
vi.mock('@/i18n/navigation', () => ({
  Link: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}))
vi.mock('@/components/media/PosterImage', () => ({ PosterImage: () => <span data-stub="poster" /> }))

import CalendarPage from '@/app/[locale]/(app)/calendar/page'
import CalendarLoading from '@/app/[locale]/(app)/calendar/loading'

const TODAY = '2026-12-14'
function ev(over: Partial<CalendarEvent>): CalendarEvent {
  return {
    id: `${over.mediaId ?? 'tv_1'}:${over.kind ?? 'episode'}:${over.date}`,
    mediaId: 'tv_1',
    type: 'tv',
    title: 'Serie',
    poster: null,
    status: 'in_progress',
    kind: 'episode',
    date: TODAY,
    precision: 'day',
    season: 1,
    episode: 2,
    ...over,
  }
}
const EVENTS: CalendarEvent[] = [
  ev({ mediaId: 'manga_x', type: 'manga', kind: 'chapter', chapter: '1170', title: 'One Piece', date: '2026-12-09' }),
  ev({ mediaId: 'tv_2', title: 'Stranger Things', date: '2026-12-12', episodeName: 'El abismo' }),
  ev({ mediaId: 'tv_1', title: 'The Last of Us', date: TODAY }),
  ev({ mediaId: 'anime_al-1', type: 'anime', title: '葬送のフリーレン', date: TODAY, time: '23:30', season: null, episode: 12 }),
  ev({ mediaId: 'anime_al-2', type: 'anime', title: '', date: '2026-12-15', season: null, episode: 9 }),
  ev({ mediaId: 'movie_9', type: 'movie', kind: 'theatrical', region: 'ES', title: 'Vengadores', date: '2026-12-18', status: 'pending' }),
  ev({ mediaId: 'game_7', type: 'game', kind: 'release', title: 'Silksong', date: '2027-01-02', status: 'pending' }),
  ev({ mediaId: 'anime_al-3', type: 'anime', kind: 'series_premiere', title: 'Reze', date: '2027-01-01', precision: 'month', status: 'pending' }),
  ev({ mediaId: 'game_8', type: 'game', kind: 'release', title: 'GTA VI', date: '2027-01-01', precision: 'year', status: 'pending' }),
  ev({ mediaId: 'game_9', type: 'game', kind: 'release', title: 'TES VI', date: null, precision: 'tba', status: 'pending' }),
]
const RESULT: CalendarResult = { events: EVENTS, candidates: 10, checked: 10, failed: 0, today: TODAY }

const EMAIL_ENV = { WEEKLY_EMAIL: '1', RESEND_API_KEY: 're', EMAIL_FROM: 'K <a@b.c>', EMAIL_TOKEN_SECRET: 'z'.repeat(40) }

async function renderPage(query: Record<string, string> = {}, locale = 'es'): Promise<string> {
  const el = (await CalendarPage({ params: Promise.resolve({ locale }), searchParams: Promise.resolve(query) })) as ReactElement
  return renderToStaticMarkup(el)
}

beforeEach(() => {
  vi.clearAllMocks()
  h.user = { id: 'u1', email: 'ana@example.com', email_confirmed_at: '2026-12-01T00:00:00Z', app_metadata: {} }
  h.calendar.mockResolvedValue(RESULT)
  h.pref.mockResolvedValue(null)
  h.lastEvent.mockResolvedValue(null)
  delete process.env.SALA_CALENDARIO
})
afterEach(() => {
  for (const k of [...Object.keys(EMAIL_ENV), 'SALA_CALENDARIO']) delete process.env[k]
})

describe('/calendar sin «Sala» (SALA_CALENDARIO apagada): marcado de hoy', () => {
  it('agenda con las tres secciones y la promo del correo', async () => {
    Object.assign(process.env, EMAIL_ENV)
    h.pref.mockResolvedValue({ weekly: false, consentVersion: null, consentedAt: null, optinRequestedAt: null, confirmedEmailHash: null })
    expect(await renderPage()).toMatchSnapshot()
  })

  it('en inglés, con el alta del correo pendiente', async () => {
    Object.assign(process.env, EMAIL_ENV)
    h.pref.mockResolvedValue({
      weekly: false,
      consentVersion: null,
      consentedAt: null,
      optinRequestedAt: new Date(Date.now() - 3_600_000).toISOString(),
      confirmedEmailHash: null,
    })
    expect(await renderPage({}, 'en')).toMatchSnapshot()
  })

  it('parcial y recortado, con filtro', async () => {
    h.calendar.mockResolvedValue({ ...RESULT, failed: 2, candidates: 60, checked: 40 })
    expect(await renderPage({ type: 'anime' })).toMatchSnapshot()
  })

  it('error al cargar', async () => {
    h.calendar.mockRejectedValue(new Error('user_media'))
    expect(await renderPage()).toMatchSnapshot()
  })

  it('ningún título consultado', async () => {
    h.calendar.mockResolvedValue({ events: [], candidates: 2, checked: 2, failed: 2, today: TODAY })
    expect(await renderPage({ type: 'game' })).toMatchSnapshot()
  })

  it('biblioteca sin nada en curso ni pendiente', async () => {
    h.calendar.mockResolvedValue({ events: [], candidates: 0, checked: 0, failed: 0, today: TODAY })
    expect(await renderPage()).toMatchSnapshot()
  })

  it('nada a la vista (con fallos y con filtro)', async () => {
    h.calendar.mockResolvedValue({ events: [], candidates: 3, checked: 3, failed: 1, today: TODAY })
    const partial = await renderPage()
    h.calendar.mockResolvedValue({ ...RESULT, events: EVENTS.filter((e) => e.type !== 'movie') })
    const filtered = await renderPage({ type: 'movie' })
    expect({ partial, filtered }).toMatchSnapshot()
  })

  it('con SALA_CALENDARIO=0 tampoco hay «Sala»', async () => {
    const before = await renderPage()
    process.env.SALA_CALENDARIO = '0'
    expect(await renderPage()).toBe(before)
    expect(before).not.toContain('data-sala')
  })

  it('esqueleto de loading.tsx', async () => {
    const html = renderToStaticMarkup((await CalendarLoading()) as ReactElement)
    expect(html).toMatchSnapshot()
    expect(html).not.toContain('data-sala')
  })
})
