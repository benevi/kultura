// ============================================================
// F-28 — Páginas: /calendar (con sesión, filtro por formato, avisos de
// calendario parcial, vuelta desde el correo) y /email/unsubscribe (sin
// sesión: abrirla no da de baja; el botón hace POST). Menú del avatar con el
// Calendario.
// ============================================================

import { LEGAL_CONTACT_EMAIL } from '@/app/.well-known/contact'
import { render, screen, within } from '@testing-library/react'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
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
  after: vi.fn(),
  markReturn: vi.fn(),
  pref: vi.fn(),
  lastEvent: vi.fn(),
}))

vi.mock('next-intl/server', () => ({
  getTranslations: async (ns: string) => {
    const t = (key: string, values?: Record<string, unknown>) =>
      `${ns}.${key}${values ? `(${Object.values(values).join(',')})` : ''}`
    // `t.rich`: la clave y, tras ella, lo que pinta cada etiqueta con su valor.
    t.rich = (key: string, values: Record<string, unknown> = {}) => {
      const plain = Object.entries(values).filter(([, v]) => typeof v !== 'function')
      const tags = Object.entries(values).filter(([, v]) => typeof v === 'function') as [string, (c: string) => unknown][]
      return [`${ns}.${key}`, ...tags.map(([, fn]) => fn(plain.map(([, v]) => String(v)).join(',')))]
    }
    return t
  },
}))
vi.mock('next/navigation', () => ({ redirect: vi.fn((to: string) => { throw new Error(`redirect:${to}`) }) }))
vi.mock('next/server', async (orig) => ({ ...(await orig<typeof import('next/server')>()), after: h.after }))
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
vi.mock('@/lib/email/digest', async (orig) => ({
  ...(await orig<typeof import('@/lib/email/digest')>()),
  markWeeklyReturn: h.markReturn,
}))
vi.mock('@/i18n/navigation', () => ({
  Link: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
  usePathname: () => '/calendar',
  useRouter: () => ({ push: vi.fn() }),
}))
vi.mock('@/components/media/PosterImage', () => ({ PosterImage: () => <span data-testid="poster" /> }))
vi.mock('@/components/layout/Header', () => ({ Header: () => <header /> }))
vi.mock('@/components/layout/Footer', () => ({ Footer: () => <footer /> }))

import CalendarPage from '@/app/[locale]/(app)/calendar/page'
import UnsubscribePage from '@/app/[locale]/email/unsubscribe/page'
import ConfirmPage from '@/app/[locale]/email/confirm/page'
import { createOptinToken, createUnsubscribeToken } from '@/lib/email/unsubscribe-token'
import { WEEKLY_EMAIL_CONSENT_VERSION } from '@/lib/email/consent'

const TODAY = '2026-12-14'
function ev(over: Partial<CalendarEvent>): CalendarEvent {
  return {
    id: `${over.mediaId ?? 'tv_1'}:${over.kind ?? 'episode'}:${over.date}`,
    mediaId: 'tv_1',
    type: 'tv',
    title: 'Serie',
    poster: 'https://image.tmdb.org/t/p/w342/a.jpg',
    status: 'in_progress',
    kind: 'episode',
    date: TODAY,
    precision: 'day',
    season: 1,
    episode: 2,
    ...over,
  }
}
const RESULT: CalendarResult = {
  events: [
    ev({ mediaId: 'tv_1', title: 'The Last of Us', date: TODAY }),
    ev({ mediaId: 'movie_9', type: 'movie', kind: 'theatrical', region: 'ES', title: 'Vengadores', date: '2026-12-18', status: 'pending' }),
    ev({ mediaId: 'game_7', type: 'game', kind: 'release', title: 'Juego', date: null, precision: 'tba', status: 'pending' }),
    ev({ mediaId: 'manga_x', type: 'manga', kind: 'chapter', chapter: '1170', title: 'One Piece', date: '2026-12-12' }),
  ],
  candidates: 4,
  checked: 4,
  failed: 0,
  today: TODAY,
}

async function renderCalendar(query: Record<string, string> = {}) {
  const page = (await CalendarPage({ params: Promise.resolve({ locale: 'es' }), searchParams: Promise.resolve(query) })) as ReactElement
  return render(page)
}

describe('/calendar', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    h.user = { id: 'u1', email: 'ana@example.com', email_confirmed_at: '2026-12-01T00:00:00Z', app_metadata: {} }
    h.calendar.mockResolvedValue(RESULT)
    h.pref.mockResolvedValue(null)
  })
  afterEach(() => {
    for (const k of ['WEEKLY_EMAIL', 'RESEND_API_KEY', 'EMAIL_FROM', 'EMAIL_TOKEN_SECRET']) delete process.env[k]
  })

  it('sin sesión: al login con vuelta', async () => {
    h.user = null
    await expect(CalendarPage({ params: Promise.resolve({ locale: 'en' }), searchParams: Promise.resolve({}) })).rejects.toThrow(
      'redirect:/en/login?next=%2Fen%2Fcalendar'
    )
  })

  it('agenda: próximos días, recién salido y más adelante, con enlace a cada ficha', async () => {
    await renderCalendar()
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('calendar.title')
    const upcoming = screen.getByRole('region', { name: 'calendar.upcoming' })
    expect(within(upcoming).getAllByRole('heading', { level: 3 }).map((x) => x.textContent)).toEqual([
      'calendar.today',
      expect.stringMatching(/viernes, 18 de diciembre/),
    ])
    expect(within(upcoming).getByRole('link', { name: 'The Last of Us' })).toHaveAttribute('href', '/media/tv/1')
    expect(within(upcoming).getByText('calendar.theatrical(España)')).toBeInTheDocument()
    expect(within(upcoming).getByText('calendar.today').closest('time')).toHaveAttribute('dateTime', TODAY)
    const recent = screen.getByRole('region', { name: 'calendar.recent' })
    expect(within(recent).getByText('calendar.chapterOut(1170)')).toBeInTheDocument()
    const later = screen.getByRole('region', { name: 'calendar.later' })
    expect(within(later).getByText('calendar.tba')).toBeInTheDocument()
    // Portada siempre con el gradiente detrás.
    expect(screen.getAllByTestId('poster')).toHaveLength(4)
  })

  it('Cal0b: sin título en el catálogo, el enlace dice «Sin título» (no el id)', async () => {
    h.calendar.mockResolvedValue({ ...RESULT, events: [ev({ mediaId: 'anime_12345', type: 'anime', title: '' })] })
    await renderCalendar()
    const link = screen.getByRole('link', { name: 'calendar.untitled' })
    expect(link).toHaveAttribute('href', '/media/anime/12345')
    // En la lista de enlaces del lector se distingue por lo que pasa.
    expect(link).toHaveAccessibleDescription('calendar.episodeOnly(2)')
    expect(screen.queryByText(/anime_12345/)).not.toBeInTheDocument()
  })

  it('filtro por formato con enlaces (sin JS) y estado actual', async () => {
    await renderCalendar({ type: 'movie' })
    const nav = screen.getByRole('navigation', { name: 'calendar.filterLabel' })
    const links = within(nav).getAllByRole('link')
    expect(links.map((a) => a.getAttribute('href'))).toEqual([
      '/calendar',
      '/calendar?type=tv',
      '/calendar?type=anime',
      '/calendar?type=movie',
      '/calendar?type=game',
      '/calendar?type=manga',
    ])
    expect(within(nav).getByRole('link', { name: 'discoverFilters.typeBadge.movie' })).toHaveAttribute('aria-current', 'true')
    expect(screen.queryByText('The Last of Us')).toBeNull()
    expect(screen.getByText('Vengadores')).toBeInTheDocument()
  })

  it('calendario parcial o recortado: lo dice, con «Reintentar» (sin role=status: llega pintado del servidor)', async () => {
    h.calendar.mockResolvedValue({ ...RESULT, failed: 1, candidates: 60, checked: 40 })
    await renderCalendar({ type: 'movie' })
    expect(screen.getByText('calendar.partial(1)')).toBeInTheDocument()
    expect(screen.getByText('calendar.truncated(40,60)')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'calendar.retry' })).toHaveAttribute('href', '/es/calendar?type=movie')
    expect(screen.queryByRole('status')).toBeNull()
  })

  it('solo recortado: lo dice sin «Reintentar»', async () => {
    h.calendar.mockResolvedValue({ ...RESULT, failed: 0, candidates: 60, checked: 40 })
    await renderCalendar()
    expect(screen.getByText('calendar.truncated(40,60)')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'calendar.retry' })).toBeNull()
  })

  it('Cal0a: si no se ha podido consultar ningún título, es un fallo, no «nada a la vista»', async () => {
    Object.assign(process.env, { WEEKLY_EMAIL: '1', RESEND_API_KEY: 're', EMAIL_FROM: 'K <a@b.c>', EMAIL_TOKEN_SECRET: 'z'.repeat(40) })
    h.pref.mockResolvedValue({ weekly: false, consentVersion: null, consentedAt: null })
    h.calendar.mockResolvedValue({ events: [], candidates: 2, checked: 2, failed: 2, today: TODAY })
    await renderCalendar()
    expect(screen.getByRole('heading', { level: 2, name: 'calendar.failedAllTitle' })).toBeInTheDocument()
    expect(screen.getByText('calendar.retryLater')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'calendar.retry' })).toHaveAttribute('href', '/es/calendar')
    expect(screen.queryByText('calendar.emptyTitle')).toBeNull()
    expect(screen.queryByText(/calendar\.partial/)).toBeNull()
    expect(screen.queryByRole('navigation')).toBeNull()
    expect(screen.queryByRole('link', { name: 'calendar.emailPromoCta' })).toBeNull()
  })

  it('Cal0a: con fallos y sin nada en lo consultado, el vacío lo matiza', async () => {
    h.calendar.mockResolvedValue({ events: [], candidates: 3, checked: 3, failed: 1, today: TODAY })
    await renderCalendar()
    expect(screen.getByRole('heading', { level: 2, name: 'calendar.emptyTitle' })).toBeInTheDocument()
    expect(screen.getByText('calendar.emptyBodyPartial(90)')).toBeInTheDocument()
    expect(screen.getByText('calendar.partial(1)')).toBeInTheDocument()
  })

  it('Cal0a: con filtro, el vacío habla del formato aunque haya fallado otro', async () => {
    h.calendar.mockResolvedValue({ events: [], candidates: 3, checked: 3, failed: 1, today: TODAY })
    await renderCalendar({ type: 'movie' })
    expect(screen.getByText('calendar.emptyFilter(90)')).toBeInTheDocument()
  })

  it('biblioteca sin nada en curso ni pendiente: estado vacío que lleva a Descubrir', async () => {
    h.calendar.mockResolvedValue({ events: [], candidates: 0, checked: 0, failed: 0, today: TODAY })
    await renderCalendar()
    expect(screen.getByRole('heading', { name: 'calendar.emptyLibraryTitle' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'calendar.emptyLibraryCta' })).toHaveAttribute('href', '/discover')
    expect(screen.queryByRole('navigation')).toBeNull()
  })

  it('vuelta desde el correo de la semana: se mide (después de responder)', async () => {
    await renderCalendar({ utm_source: 'email', utm_medium: 'email', utm_campaign: 'weekly-2026-W51' })
    expect(h.after).toHaveBeenCalledTimes(1)
    await h.after.mock.calls[0][0]()
    expect(h.markReturn).toHaveBeenCalledWith({}, 'u1', '2026-W51')
    vi.clearAllMocks()
    h.calendar.mockResolvedValue(RESULT)
    await renderCalendar({ utm_source: 'x', utm_campaign: 'weekly-2026-W51' })
    expect(h.after).not.toHaveBeenCalled()
  })

  it('con el correo disponible y sin activar: invitación a Ajustes', async () => {
    Object.assign(process.env, { WEEKLY_EMAIL: '1', RESEND_API_KEY: 're', EMAIL_FROM: 'K <a@b.c>', EMAIL_TOKEN_SECRET: 'z'.repeat(40) })
    h.pref.mockResolvedValue({ weekly: false, consentVersion: null, consentedAt: null })
    await renderCalendar()
    expect(screen.getByRole('link', { name: 'calendar.emailPromoCta' })).toHaveAttribute('href', '/settings#email')
    h.pref.mockResolvedValue({ weekly: true, consentVersion: 'v', consentedAt: 'x' })
    const { container } = await renderCalendar()
    expect(within(container).queryByRole('link', { name: 'calendar.emailPromoCta' })).toBeNull()
  })

  describe('Cal0c: la promo del correo', () => {
    const now = Date.now()
    const ago = (h: number) => new Date(now - h * 3_600_000).toISOString()
    const off = { weekly: false, consentVersion: 'v', consentedAt: null, optinRequestedAt: null, confirmedEmailHash: null }
    beforeEach(() => {
      Object.assign(process.env, { WEEKLY_EMAIL: '1', RESEND_API_KEY: 're', EMAIL_FROM: 'K <a@b.c>', EMAIL_TOKEN_SECRET: 'z'.repeat(40) })
      h.lastEvent.mockResolvedValue(null)
    })

    it('tras una baja expresa: no se insiste (ni se ofrece ni se pide confirmar)', async () => {
      h.pref.mockResolvedValue({ ...off, unsubscribedAt: ago(48) })
      h.lastEvent.mockResolvedValue({ action: 'opt_out', source: 'one_click', createdAt: ago(48) })
      await renderCalendar()
      expect(screen.queryByRole('complementary')).toBeNull()
      expect(h.lastEvent).toHaveBeenCalledWith(expect.anything(), 'u1')
    })

    it('baja que no pidió (cambió de dirección): se vuelve a ofrecer', async () => {
      h.pref.mockResolvedValue({ ...off, unsubscribedAt: ago(48) })
      h.lastEvent.mockResolvedValue({ action: 'opt_out', source: 'email_changed', createdAt: ago(48) })
      await renderCalendar()
      expect(screen.getByRole('link', { name: 'calendar.emailPromoCta' })).toBeInTheDocument()
    })

    it('alta pendiente: «Revisa tu correo», sin «Activar» pero con salida a Ajustes; el registro no se lee', async () => {
      h.pref.mockResolvedValue({ ...off, optinRequestedAt: ago(1), unsubscribedAt: ago(48) })
      await renderCalendar()
      const promo = screen.getByRole('complementary', { name: 'calendar.emailPendingTitle' })
      expect(within(promo).getByText('calendar.emailPendingBody')).toBeInTheDocument()
      expect(within(promo).queryByRole('link', { name: 'calendar.emailPromoCta' })).toBeNull()
      expect(within(promo).getByRole('link', { name: 'calendar.emailPendingCta' })).toHaveAttribute('href', '/settings#email')
      expect(h.lastEvent).not.toHaveBeenCalled()
    })

    it('sin nada en la biblioteca: no hay nada que mandar, no se ofrece (ni se lee el registro)', async () => {
      h.pref.mockResolvedValue({ ...off, unsubscribedAt: ago(48) })
      h.calendar.mockResolvedValue({ events: [], candidates: 0, checked: 0, failed: 0, today: TODAY })
      await renderCalendar()
      expect(screen.queryByRole('complementary')).toBeNull()
      expect(h.lastEvent).not.toHaveBeenCalled()
    })
  })

  it('si el calendario falla del todo: su h2, qué hacer y «Reintentar» (no pantalla de error), sin la promo del correo', async () => {
    Object.assign(process.env, { WEEKLY_EMAIL: '1', RESEND_API_KEY: 're', EMAIL_FROM: 'K <a@b.c>', EMAIL_TOKEN_SECRET: 'z'.repeat(40) })
    h.pref.mockResolvedValue({ weekly: false, consentVersion: null, consentedAt: null })
    h.calendar.mockRejectedValue(new Error('down'))
    await renderCalendar({ type: 'anime' })
    expect(screen.getByRole('heading', { level: 2, name: 'calendar.loadErrorTitle' })).toBeInTheDocument()
    expect(screen.getByText('calendar.retryLater')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'calendar.retry' })).toHaveAttribute('href', '/es/calendar?type=anime')
    expect(screen.queryByText(/calendar\.partial/)).toBeNull()
    expect(screen.queryByRole('link', { name: 'calendar.emailPromoCta' })).toBeNull()
  })
})

describe('/email/confirm (doble opt-in)', () => {
  const SECRET = 'q'.repeat(40)
  beforeEach(() => {
    process.env.EMAIL_TOKEN_SECRET = SECRET
  })
  afterEach(() => {
    delete process.env.EMAIL_TOKEN_SECRET
  })
  async function renderPage(query: Record<string, string>, locale = 'es') {
    const page = (await ConfirmPage({ params: Promise.resolve({ locale }), searchParams: Promise.resolve(query) })) as ReactElement
    return render(page)
  }
  const U = '11111111-1111-4111-8111-111111111111'

  it('abrir el enlace NO activa nada: pide confirmar con un POST', async () => {
    const t = createOptinToken(U, 'a@x.es', WEEKLY_EMAIL_CONSENT_VERSION, SECRET)
    const { container } = await renderPage({ t })
    const form = container.querySelector('form')!
    expect(form).toHaveAttribute('method', 'post')
    expect(form).toHaveAttribute('action', '/api/email/confirm')
    expect((form.querySelector('input[name="t"]') as HTMLInputElement).value).toBe(t)
    expect(screen.getByRole('button', { name: 'email.confirm.confirm' })).toBeInTheDocument()
  })

  it('enlace de baja, falso o caducado: no se ofrece confirmar', async () => {
    await renderPage({ t: createUnsubscribeToken(U, SECRET) })
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('email.confirm.invalidTitle')
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('texto viejo: stale', async () => {
    await renderPage({ t: createOptinToken(U, 'a@x.es', '2020-01-v0', SECRET) })
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('email.confirm.staleTitle')
  })

  it('hecho: enlace al calendario', async () => {
    await renderPage({ status: 'done' }, 'en')
    expect(screen.getByRole('link', { name: 'email.confirm.calendar' })).toHaveAttribute('href', '/en/calendar')
  })

  it('no se indexa ni manda el token como referrer', async () => {
    const { generateMetadata } = await import('@/app/[locale]/email/confirm/page')
    expect(await generateMetadata()).toMatchObject({ robots: { index: false, follow: false }, referrer: 'no-referrer' })
  })
})

describe('/email/unsubscribe', () => {
  const SECRET = 'q'.repeat(40)
  beforeEach(() => {
    process.env.EMAIL_TOKEN_SECRET = SECRET
  })
  afterEach(() => {
    delete process.env.EMAIL_TOKEN_SECRET
  })

  async function renderPage(query: Record<string, string>, locale = 'es') {
    const page = (await UnsubscribePage({ params: Promise.resolve({ locale }), searchParams: Promise.resolve(query) })) as ReactElement
    return render(page)
  }

  it('con enlace válido: pide confirmar con un POST (abrirla no da de baja)', async () => {
    const t = createUnsubscribeToken('11111111-1111-4111-8111-111111111111', SECRET)
    const { container } = await renderPage({ t }, 'en')
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('email.unsubscribe.title')
    const form = container.querySelector('form')!
    expect(form).toHaveAttribute('method', 'post')
    expect(form).toHaveAttribute('action', '/api/email/unsubscribe')
    expect((form.querySelector('input[name="t"]') as HTMLInputElement).value).toBe(t)
    expect((form.querySelector('input[name="l"]') as HTMLInputElement).value).toBe('en')
    expect(screen.getByRole('button', { name: 'email.unsubscribe.confirm' })).toBeInTheDocument()
  })

  it('hecho', async () => {
    await renderPage({ status: 'done' })
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('email.unsubscribe.doneTitle')
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('enlace falso: lo dice y ofrece Ajustes y el correo de contacto (A24)', async () => {
    await renderPage({ t: 'v1.Zm9v.YmFy' })
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('email.unsubscribe.invalidTitle')
    expect(screen.getByRole('link', { name: 'email.unsubscribe.settings' })).toHaveAttribute('href', '/es/settings#email')
    expect(screen.getByRole('link', { name: LEGAL_CONTACT_EMAIL })).toHaveAttribute('href', `mailto:${LEGAL_CONTACT_EMAIL}`)
  })

  it('enlace caducado con firma válida: se puede dar de baja igual (A24, Q9)', async () => {
    const old = createUnsubscribeToken('11111111-1111-4111-8111-111111111111', SECRET, new Date('2020-01-01T00:00:00Z'))
    await renderPage({ t: old })
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('email.unsubscribe.title')
    expect(screen.getByRole('button', { name: 'email.unsubscribe.confirm' })).toBeInTheDocument()
  })

  it('error: permite reintentar con el mismo enlace', async () => {
    await renderPage({ status: 'error', t: 'v1.a.b' })
    expect(screen.getByRole('button', { name: 'email.unsubscribe.retry' })).toBeInTheDocument()
  })

  it('no se indexa ni manda el token como referrer', async () => {
    const { generateMetadata } = await import('@/app/[locale]/email/unsubscribe/page')
    expect(await generateMetadata()).toMatchObject({ robots: { index: false, follow: false }, referrer: 'no-referrer' })
  })
})
