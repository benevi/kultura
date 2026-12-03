// ============================================================
// KULTURA — /calendar en «Sala» (fase 8.5 Cal1, SALA_CALENDARIO=1).
// Orden de las secciones («Últimos 7 días» arriba y plegado), encabezados
// (h1, h2 por sección, h3 por día en <time>, «Hoy» y «Mañana» destacados),
// estados con las piezas de «Sala» (sin role=status ni alert: llega pintado
// del servidor), fuentes enlazadas, el filtro (Cal3) y el esqueleto de
// loading.tsx.
// ============================================================

import { fireEvent, render, screen, within } from '@testing-library/react'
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
  pref: vi.fn(),
  progress: vi.fn(),
}))

vi.mock('next-intl/server', () => ({
  getTranslations: async (ns: string) => {
    const t = (key: string, values?: Record<string, unknown>) =>
      `${ns}.${key}${values ? `(${Object.values(values).join(',')})` : ''}`
    // Las etiquetas del texto enriquecido se pintan con su función, en orden.
    t.rich = (key: string, tags: Record<string, (chunks: string) => unknown>) => [
      `${ns}.${key}:`,
      ...Object.entries(tags).map(([name, fn]) => <span key={name}>{fn(name.toUpperCase()) as ReactElement}</span>),
    ]
    return t
  },
}))
vi.mock('next-intl', () => ({
  useTranslations: (ns: string) => (key: string) => `${ns}.${key}`,
  useLocale: () => 'es',
}))
vi.mock('next/navigation', () => ({ redirect: vi.fn((to: string) => { throw new Error(`redirect:${to}`) }) }))
vi.mock('next/server', async (orig) => ({ ...(await orig<typeof import('next/server')>()), after: vi.fn() }))
vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({ auth: { getUser: async () => ({ data: { user: h.user }, error: null }) } }),
}))
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: () => ({}) }))
vi.mock('@/lib/calendar/data', () => ({ getUserCalendar: h.calendar }))
vi.mock('@/lib/calendar/mark-seen', async (orig) => ({
  ...(await orig<typeof import('@/lib/calendar/mark-seen')>()),
  readMarkProgress: h.progress,
}))
vi.mock('@/lib/library/actions', () => ({ saveLibraryEntry: vi.fn() }))
vi.mock('@/lib/email/preferences', async (orig) => ({
  ...(await orig<typeof import('@/lib/email/preferences')>()),
  readWeeklyEmailPreference: h.pref,
  readLastConsentEvent: vi.fn(async () => null),
}))
vi.mock('@/lib/logger', () => ({ createLogger: () => ({ error: vi.fn(), warn: vi.fn(), info: vi.fn() }) }))
vi.mock('@/i18n/navigation', () => ({
  Link: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}))
vi.mock('@/components/media/PosterImage', () => ({ PosterImage: () => <span data-testid="poster" /> }))
// Las hojas de «Sala» llegan por next/dynamic: aquí, nada.
vi.mock('@/components/layout/sala/SalaChromeAssets', () => ({ SalaChromeAssets: () => null }))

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
  ev({ mediaId: 'tv_2', title: 'Stranger Things', date: '2026-12-13' }),
  ev({ mediaId: 'tv_3', title: 'Dark', date: '2026-12-13' }),
  ev({ mediaId: 'tv_1', title: 'The Last of Us', date: TODAY }),
  ev({ mediaId: 'anime_al-2', type: 'anime', title: 'Frieren', date: '2026-12-15', season: null, episode: 9 }),
  ev({ mediaId: 'movie_9', type: 'movie', kind: 'theatrical', region: 'ES', title: 'Vengadores', date: '2026-12-18', status: 'pending' }),
  ev({ mediaId: 'game_8', type: 'game', kind: 'release', title: 'GTA VI', date: '2027-01-01', precision: 'year', status: 'pending' }),
]
const RESULT: CalendarResult = { events: EVENTS, candidates: 7, checked: 7, failed: 0, today: TODAY }

async function renderCalendar(query: Record<string, string> = {}) {
  const page = (await CalendarPage({ params: Promise.resolve({ locale: 'es' }), searchParams: Promise.resolve(query) })) as ReactElement
  // La página devuelve `<SalaCalendar>`, componente de servidor asíncrono: se resuelve aquí.
  const Sala = page.type as (props: unknown) => Promise<ReactElement>
  return render(await Sala(page.props))
}

beforeEach(() => {
  vi.clearAllMocks()
  process.env.SALA_CALENDARIO = '1'
  h.user = { id: 'u1', email: 'ana@example.com', email_confirmed_at: '2026-12-01T00:00:00Z', app_metadata: {} }
  h.calendar.mockResolvedValue(RESULT)
  h.pref.mockResolvedValue(null)
  h.progress.mockResolvedValue(new Map())
})
afterEach(() => {
  delete process.env.SALA_CALENDARIO
})

describe('/calendar en «Sala»', () => {
  it('h1 de «Sala» y las secciones en orden: últimos 7 días, próximos días, más adelante', async () => {
    const { container } = await renderCalendar()
    const main = container.querySelector('main[data-sala-calendar]')!
    expect(main).not.toBeNull()
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('calendar.title')
    expect(screen.getByRole('heading', { level: 1 })).toHaveClass('sala-type-heading')
    const order = [...main.querySelectorAll('[data-sala-calendar-section]')].map((s) => s.getAttribute('data-sala-calendar-section'))
    expect(order).toEqual(['recent', 'upcoming', 'later'])
    expect(screen.getAllByRole('heading', { level: 2 }).map((x) => x.textContent)).toEqual([
      'calendar.recentTitle',
      'calendar.upcoming',
      'calendar.later',
    ])
    for (const h2 of screen.getAllByRole('heading', { level: 2 })) expect(h2).toHaveClass('sala-type-data')
  })

  it('«Últimos 7 días» llega plegado, con el número de fechas en el resumen', async () => {
    await renderCalendar()
    const recent = screen.getByRole('region', { name: 'calendar.recentTitle' })
    const details = recent.querySelector('details')!
    expect(details).not.toBeNull()
    expect(details.open).toBe(false)
    const summary = details.querySelector('summary')!
    expect(summary).toHaveTextContent('calendar.recentShow(3)')
    // Lo de dentro existe (sin JS que lo pida después): un h3 por día, de lo más reciente a lo más antiguo.
    expect(within(details).getAllByRole('heading', { level: 3, hidden: true }).map((x) => x.querySelector('time')?.getAttribute('dateTime'))).toEqual([
      '2026-12-13',
      '2026-12-09',
    ])
    expect(within(details).getByText('One Piece')).toBeInTheDocument()
  })

  it('días en <time>, con «Hoy» y «Mañana» destacados y la fecha entera al lado', async () => {
    await renderCalendar()
    const upcoming = screen.getByRole('region', { name: 'calendar.upcoming' })
    const days = within(upcoming).getAllByRole('heading', { level: 3 })
    expect(days.map((d) => d.textContent)).toEqual([
      'calendar.today, lunes, 14 de diciembre',
      'calendar.tomorrow, martes, 15 de diciembre',
      'viernes, 18 de diciembre',
    ])
    expect(days.map((d) => d.querySelector('time')?.getAttribute('dateTime'))).toEqual(['2026-12-14', '2026-12-15', '2026-12-18'])
    expect(days.map((d) => d.getAttribute('data-sala-calendar-day'))).toEqual(['soon', 'soon', null])
    expect(within(days[0]).getByText('calendar.today')).toHaveClass('bg-sala-ink', 'text-sala-background')
    // «Ayer» no se destaca: lo destacado es lo que llega.
    const recent = screen.getByRole('region', { name: 'calendar.recentTitle' })
    const yesterday = within(recent).getAllByRole('heading', { level: 3, hidden: true })[0]
    expect(yesterday).toHaveTextContent('calendar.yesterday, domingo, 13 de diciembre')
    expect(yesterday).not.toHaveAttribute('data-sala-calendar-day')
    // Más adelante, sin día: sin <time>.
    const later = screen.getByRole('region', { name: 'calendar.later' })
    expect(within(later).getByRole('heading', { level: 3 })).toHaveTextContent('calendar.inYear(2027)')
  })

  it('sin «Últimos 7 días» si no hay nada en la última semana', async () => {
    h.calendar.mockResolvedValue({ ...RESULT, events: EVENTS.filter((e) => e.date === null || e.date >= TODAY) })
    const { container } = await renderCalendar()
    expect(container.querySelector('details')).toBeNull()
    expect(screen.getAllByRole('heading', { level: 2 }).map((x) => x.textContent)).toEqual(['calendar.upcoming', 'calendar.later'])
  })

  it('fuentes en 14 px, con TMDB y RAWG enlazados (otra pestaña)', async () => {
    const { container } = await renderCalendar()
    const sources = container.querySelector('[data-sala-calendar-sources]')!
    expect(sources).toHaveClass('sala-type-small', 'text-sala-ink-secondary')
    expect(within(sources as HTMLElement).getByRole('link', { name: /TMDB/ })).toHaveAttribute('href', 'https://www.themoviedb.org/')
    expect(within(sources as HTMLElement).getByRole('link', { name: /RAWG/ })).toHaveAttribute('href', 'https://rawg.io/')
    expect(within(sources as HTMLElement).getByRole('link', { name: /TMDB/ })).toHaveAttribute('target', '_blank')
  })

  it('parcial y recortado: dos avisos, el de aviso con «Reintentar» (recarga completa), sin papel de región viva', async () => {
    h.calendar.mockResolvedValue({ ...RESULT, failed: 1, candidates: 60, checked: 40 })
    const { container } = await renderCalendar({ type: 'movie' })
    const [notice, info] = [...container.querySelectorAll('[data-sala-notice]')] as HTMLElement[]
    expect(notice).toHaveAttribute('data-sala-notice', 'warning')
    expect(notice).toHaveTextContent('calendar.partial(1)')
    expect(notice).not.toHaveTextContent('calendar.truncated')
    expect(within(notice).getByRole('link', { name: 'calendar.retry' })).toHaveAttribute('href', '/es/calendar?type=movie')
    expect(info).toHaveAttribute('data-sala-notice', 'info')
    expect(info).toHaveTextContent('calendar.truncatedChecked(40,60)')
    expect(within(info).queryByRole('link', { name: 'calendar.retry' })).toBeNull()
    // Los avisos llegan pintados: sin papel (las regiones de los toasts de Cal5 van aparte, vacías).
    expect(container.querySelector('[data-sala-notice][role]')).toBeNull()
  })

  it('solo recortado: aviso de información, sin «Reintentar»', async () => {
    h.calendar.mockResolvedValue({ ...RESULT, candidates: 60, checked: 40 })
    const { container } = await renderCalendar()
    const notices = container.querySelectorAll('[data-sala-notice]')
    expect(notices).toHaveLength(1)
    expect(notices[0]).toHaveAttribute('data-sala-notice', 'info')
    // Qué se mira y qué queda fuera (K16), con la biblioteca para cambiarlo.
    expect(notices[0]).toHaveTextContent('calendar.truncatedChecked(40,60)')
    expect(within(notices[0] as HTMLElement).getByRole('link', { name: 'calendar.libraryCta' })).toHaveAttribute('href', '/library')
    expect(screen.queryByRole('link', { name: 'calendar.retry' })).toBeNull()
    expect(container.querySelector('[data-sala-notice][role]')).toBeNull()
  })

  it('error al cargar: bloque de error con h2 y «Reintentar», sin filtro, fuentes ni promo', async () => {
    h.calendar.mockRejectedValue(new Error('user_media'))
    const { container } = await renderCalendar()
    expect(container.querySelector('[data-sala-block-state]')).toHaveAttribute('data-sala-block-state', 'error')
    expect(screen.getByRole('heading', { level: 2, name: 'calendar.loadErrorTitle' })).toBeInTheDocument()
    expect(screen.getByText('calendar.retryLater')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'calendar.retry' })).toHaveAttribute('href', '/es/calendar')
    expect(screen.queryByRole('navigation')).toBeNull()
    expect(container.querySelector('[data-sala-calendar-sources]')).toBeNull()
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('ningún título consultado: error, no «nada a la vista»', async () => {
    h.calendar.mockResolvedValue({ events: [], candidates: 2, checked: 2, failed: 2, today: TODAY })
    const { container } = await renderCalendar({ type: 'game' })
    expect(container.querySelector('[data-sala-block-state]')).toHaveAttribute('data-sala-block-state', 'error')
    expect(screen.getByRole('heading', { level: 2, name: 'calendar.failedAllTitle' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'calendar.retry' })).toHaveAttribute('href', '/es/calendar?type=game')
    expect(screen.queryByText('calendar.emptyTitle')).toBeNull()
    expect(container.querySelector('[data-sala-notice]')).toBeNull()
  })

  it('biblioteca vacía y «nada a la vista»: bloques neutros con su enlace', async () => {
    h.calendar.mockResolvedValue({ events: [], candidates: 0, checked: 0, failed: 0, today: TODAY })
    const empty = await renderCalendar()
    expect(empty.container.querySelector('[data-sala-block-state]')).toHaveAttribute('data-sala-block-state', 'neutral')
    expect(screen.getByRole('link', { name: 'calendar.emptyLibraryCta' })).toHaveAttribute('href', '/discover')
    expect(empty.container.querySelector('[data-sala-calendar-sources]')).toBeNull()
    empty.unmount()

    h.calendar.mockResolvedValue({ events: [], candidates: 3, checked: 3, failed: 1, today: TODAY })
    await renderCalendar()
    expect(screen.getByRole('heading', { level: 2, name: 'calendar.emptyTitle' })).toBeInTheDocument()
    expect(screen.getByText('calendar.emptyBodyPartial(90)')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'calendar.libraryCta' })).toHaveAttribute('href', '/library')
  })
})

describe('filas de «Sala» (Cal2)', () => {
  it('cada evento es una tarjeta en fila: un enlace con solo el título, el formato en palabras y lo que pasa', async () => {
    const { container } = await renderCalendar()
    const link = screen.getByRole('link', { name: 'Dark' })
    expect(link).toHaveAttribute('href', '/media/tv/3')
    const card = link.closest('[data-sala-card]')!
    expect(card).toHaveAttribute('data-sala-card', 'row')
    // Lo que pasa describe el enlace («Sin título» se distingue así, Cal0b).
    const what = document.getElementById(link.getAttribute('aria-describedby')!)!
    expect(what.textContent).toBe('calendar.episodeSeason(1,2)')
    expect(within(card as HTMLElement).getByText('discoverFilters.typeBadge.tv')).toBeInTheDocument()
    // Sin el panel de hoy ni su `PosterFrame`.
    expect(container.querySelector('.rounded-bento')).toBeNull()
    expect(container.querySelectorAll('[data-sala-card="row"]')).toHaveLength(EVENTS.length)
  })

  it('título con su lang y original debajo con el suyo (K10, biblia §3)', async () => {
    h.calendar.mockResolvedValue({
      ...RESULT,
      events: [
        ev({ mediaId: 'anime_al-5', type: 'anime', title: '葬送のフリーレン', titleLang: 'ja' }),
        ev({ mediaId: 'movie_7', type: 'movie', kind: 'theatrical', region: 'ES', title: 'Parásitos', originalTitle: { text: '기생충', lang: 'ko' } }),
        ev({ mediaId: 'tv_8', title: 'Serie rara', originalTitle: { text: 'Ŧítulo', lang: null } }),
      ],
    })
    await renderCalendar()
    const frieren = screen.getByRole('link', { name: '葬送のフリーレン' })
    expect(frieren.querySelector('span')).toHaveAttribute('lang', 'ja')
    expect(screen.getByText('기생충')).toHaveAttribute('lang', 'ko')
    // Original fuera del enlace.
    expect(screen.getByRole('link', { name: 'Parásitos' })).not.toHaveTextContent('기생충')
    // Sin idioma conocido: se enseña, sin marcar.
    expect(screen.getByText('Ŧítulo')).not.toHaveAttribute('lang')
  })

  it('con instante: la hora delante en <time> y lo que pasa sin «(hora de Madrid)»', async () => {
    h.calendar.mockResolvedValue({
      ...RESULT,
      events: [ev({ mediaId: 'anime_al-2', type: 'anime', title: 'Frieren', season: null, episode: 9, time: '23:30', at: '2026-12-14T22:30:00.000Z' })],
    })
    const { container } = await renderCalendar()
    const time = container.querySelector('time[datetime="2026-12-14T22:30:00.000Z"]')!
    expect(time).not.toBeNull()
    expect(time).toHaveClass('tabular-nums')
    // El enlace se describe con la hora y lo que pasa, en ese orden.
    const link = screen.getByRole('link', { name: 'Frieren' })
    const [timeId, whatId] = link.getAttribute('aria-describedby')!.split(' ')
    expect(document.getElementById(timeId)).toBe(time)
    expect(document.getElementById(whatId)!.textContent).toBe('calendar.episodeOnly(9)')
  })

  it('sin instante (calendario guardado antes de Cal2): la hora de Madrid con su etiqueta', async () => {
    h.calendar.mockResolvedValue({
      ...RESULT,
      events: [ev({ mediaId: 'anime_al-2', type: 'anime', title: 'Frieren', season: null, episode: 9, time: '23:30' })],
    })
    const { container } = await renderCalendar()
    expect(screen.getByText('calendar.madridTime(23:30)')).toBeInTheDocument()
    expect(container.querySelector('time[datetime*="T"]')).toBeNull()
  })

  it('«Sin título»: el nombre del enlace es «Sin título» y sin lang', async () => {
    h.calendar.mockResolvedValue({ ...RESULT, events: [ev({ mediaId: 'anime_al-9', type: 'anime', title: '', titleLang: 'ja' })] })
    await renderCalendar()
    const link = screen.getByRole('link', { name: 'calendar.untitled' })
    expect(link.querySelector('[lang]')).toBeNull()
  })
})

describe('filtro de «Sala» (Cal3)', () => {
  const nav = () => screen.getByRole('navigation', { name: 'calendar.filterLabel' })

  it('«Todo» y solo los formatos con fechas, en plural y en el orden de siempre', async () => {
    // Uno de hace más de una semana (ya no se pinta): no cuenta.
    h.calendar.mockResolvedValue({
      ...RESULT,
      events: [
        ...EVENTS.filter((e) => e.type !== 'manga'),
        ev({ mediaId: 'manga_old', type: 'manga', kind: 'chapter', chapter: '1', title: 'Viejo', date: '2026-12-01' }),
      ],
    })
    await renderCalendar()
    const links = within(nav()).getAllByRole('link')
    expect(links.map((l) => l.textContent)).toEqual([
      'calendar.filterAll',
      'filters.tv',
      'filters.anime',
      'filters.movie',
      'filters.game',
    ])
    expect(links.map((l) => l.getAttribute('href'))).toEqual([
      '/calendar',
      '/calendar?type=tv',
      '/calendar?type=anime',
      '/calendar?type=movie',
      '/calendar?type=game',
    ])
  })

  it('en líneas, sin desplazamiento (el foco no queda recortado)', async () => {
    await renderCalendar()
    const list = within(nav()).getByRole('list')
    expect(list).toHaveClass('flex-wrap')
    expect(nav().className).not.toMatch(/overflow/)
    expect(list.className).not.toMatch(/overflow|w-max/)
  })

  it('el elegido: aria-current="page", lleno y con la marca; los demás sin ella', async () => {
    await renderCalendar({ type: 'anime' })
    const links = within(nav()).getAllByRole('link')
    const current = links.filter((l) => l.getAttribute('aria-current') === 'page')
    expect(current).toHaveLength(1)
    expect(current[0]).toHaveTextContent('filters.anime')
    expect(current[0]).toHaveClass('bg-sala-accent')
    expect(current[0].querySelector('svg[aria-hidden="true"]')).not.toBeNull()
    for (const l of links.filter((x) => x !== current[0])) {
      expect(l.querySelector('svg')).toBeNull()
      expect(l).toHaveClass('border-sala-ink')
    }
  })

  it('sin filtro, «Todo» es el elegido', async () => {
    await renderCalendar()
    expect(within(nav()).getByRole('link', { current: 'page' })).toHaveTextContent('calendar.filterAll')
  })

  it('con un solo formato no hay nada que filtrar: sin filtro', async () => {
    h.calendar.mockResolvedValue({ ...RESULT, events: EVENTS.filter((e) => e.type === 'tv') })
    await renderCalendar()
    expect(screen.queryByRole('navigation', { name: 'calendar.filterLabel' })).toBeNull()
  })

  it('un formato elegido sin fechas: sigue en el filtro, y el vacío ofrece «Ver todos los formatos»', async () => {
    h.calendar.mockResolvedValue({ ...RESULT, events: EVENTS.filter((e) => e.type === 'tv') })
    const { container } = await renderCalendar({ type: 'movie' })
    const links = within(nav()).getAllByRole('link')
    expect(links.map((l) => l.textContent)).toEqual(['calendar.filterAll', 'filters.tv', 'filters.movie'])
    expect(within(nav()).getByRole('link', { current: 'page' })).toHaveTextContent('filters.movie')
    const empty = container.querySelector('[data-sala-block-state]') as HTMLElement
    // El vacío nombra el formato (Cal4).
    expect(within(empty).getByText('calendar.emptyFilterType(movie,90)')).toBeInTheDocument()
    expect(within(empty).getByRole('link', { name: 'calendar.filterShowAll' })).toHaveAttribute('href', '/calendar')
    expect(within(empty).getByRole('link', { name: 'calendar.libraryCta' })).toHaveAttribute('href', '/library')
  })
})

describe('promo del correo en «Sala» (Cal4)', () => {
  const EMAIL_ENV = { WEEKLY_EMAIL: '1', RESEND_API_KEY: 're', EMAIL_FROM: 'K <a@b.c>', EMAIL_TOKEN_SECRET: 'z'.repeat(40) }
  const PREF = { weekly: false, consentVersion: null, consentedAt: null, optinRequestedAt: null, confirmedEmailHash: null }
  afterEach(() => {
    for (const k of Object.keys(EMAIL_ENV)) delete process.env[k]
  })

  it('oferta: aside en el panel con h2 y un enlace-botón secundario a Ajustes (#email), tras la agenda', async () => {
    Object.assign(process.env, EMAIL_ENV)
    h.pref.mockResolvedValue(PREF)
    const { container } = await renderCalendar()
    const aside = screen.getByRole('complementary', { name: 'calendar.emailPromoTitle' })
    expect(aside).toHaveAttribute('data-sala-calendar-promo', 'offer')
    expect(aside).toHaveClass('bg-sala-panel')
    expect(aside.className).not.toMatch(/rounded-bento|surface/)
    expect(within(aside).getByRole('heading', { level: 2 })).toHaveClass('sala-type-data')
    const cta = within(aside).getByRole('link', { name: 'calendar.emailPromoCta' })
    expect(cta).toHaveAttribute('href', '/settings#email')
    expect(cta).toHaveClass('border-sala-ink')
    // Después de la agenda y antes de las fuentes.
    const sections = container.querySelectorAll('[data-sala-calendar-section]')
    const last = sections[sections.length - 1]
    expect(last.compareDocumentPosition(aside) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    const sources = container.querySelector('[data-sala-calendar-sources]')!
    expect(aside.compareDocumentPosition(sources) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('alta pendiente: «revisa tu correo» con un enlace suelto a Ajustes, sin botón', async () => {
    Object.assign(process.env, EMAIL_ENV)
    h.pref.mockResolvedValue({ ...PREF, optinRequestedAt: new Date(Date.now() - 3_600_000).toISOString() })
    await renderCalendar()
    const aside = screen.getByRole('complementary', { name: 'calendar.emailPendingTitle' })
    expect(aside).toHaveAttribute('data-sala-calendar-promo', 'pending')
    expect(within(aside).getByText('calendar.emailPendingBody')).toBeInTheDocument()
    const link = within(aside).getByRole('link', { name: 'calendar.emailPendingCta' })
    expect(link).toHaveAttribute('href', '/settings#email')
    expect(link.className).not.toMatch(/border-sala-ink|bg-sala-accent/)
  })

  it('sin el correo configurado o ya suscrito: sin promo', async () => {
    await renderCalendar()
    expect(screen.queryByRole('complementary')).toBeNull()
    Object.assign(process.env, EMAIL_ENV)
    h.pref.mockResolvedValue({ ...PREF, weekly: true })
    await renderCalendar()
    expect(screen.queryByRole('complementary')).toBeNull()
  })
})

describe('«Visto» / «Leído» (Cal5)', () => {
  const marks = () => [...document.querySelectorAll('[data-calendar-mark]')].map((b) => b.getAttribute('aria-label'))

  it('en las filas «En curso» de hoy y de la última semana, una por título; ni pendientes ni futuras', async () => {
    await renderCalendar()
    // Hoy: The Last of Us; última semana: Stranger Things, Dark y el capítulo de One Piece.
    // No: Frieren (mañana), Vengadores (pendiente) ni GTA VI (año).
    expect(marks().sort()).toEqual(
      [
        'calendar.markRead: One Piece, calendar.chapterNext(1170)',
        'calendar.markSeen: Dark, calendar.episodeSeason(1,2)',
        'calendar.markSeen: Stranger Things, calendar.episodeSeason(1,2)',
        'calendar.markSeen: The Last of Us, calendar.episodeSeason(1,2)',
      ].sort()
    )
    // Lee el progreso de esos títulos, una vez.
    expect(h.progress).toHaveBeenCalledTimes(1)
    expect([...h.progress.mock.calls[0][2]].sort()).toEqual(['manga_x', 'tv_1', 'tv_2', 'tv_3'])
  })

  it('el botón va fuera del enlace de la tarjeta, sin pulsar', async () => {
    await renderCalendar()
    const btn = screen.getByRole('button', { name: /^calendar\.markSeen: The Last of Us/ })
    expect(btn).toHaveAttribute('aria-pressed', 'false')
    expect(btn.closest('a')).toBeNull()
    expect(btn.closest('[data-sala-card]')).not.toBeNull()
  })

  it('si el progreso guardado ya llega, no se ofrece; si no se puede leer, ningún botón', async () => {
    h.progress.mockResolvedValue(new Map([['tv_1', { season: 1, episode: 2 }]]))
    const a = await renderCalendar()
    expect(marks().some((m) => m!.includes('The Last of Us'))).toBe(false)
    expect(marks()).toHaveLength(3)
    a.unmount()
    h.progress.mockRejectedValue(new Error('user_media'))
    await renderCalendar()
    expect(marks()).toHaveLength(0)
    expect(screen.getByRole('link', { name: 'The Last of Us' })).toBeInTheDocument()
  })

  it('si marcar salta episodios, el aviso dice por dónde ibas (Cal5b)', async () => {
    h.progress.mockResolvedValue(new Map([['manga_x', { chapter: 1100 }]]))
    await renderCalendar()
    fireEvent.click(screen.getByRole('button', { name: /^calendar\.markRead: One Piece/ }))
    const zone = screen.getByRole('region', { name: 'media_detail.salaToastRegion' })
    expect(await within(zone).findByText(/^calendar\.markDoneSkipped/)).toHaveTextContent('calendar.chapterNext(1100)')
  })

  it('los avisos tienen su región (con nombre), fuera de los avisos de la página', async () => {
    await renderCalendar()
    expect(screen.getByRole('region', { name: 'media_detail.salaToastRegion' })).toBeInTheDocument()
  })
})

describe('filtro sin fechas: una sola salida (Cal5, [P] de Cal4)', () => {
  const EMAIL_ENV = { WEEKLY_EMAIL: '1', RESEND_API_KEY: 're', EMAIL_FROM: 'K <a@b.c>', EMAIL_TOKEN_SECRET: 'z'.repeat(40) }
  afterEach(() => {
    for (const k of Object.keys(EMAIL_ENV)) delete process.env[k]
  })

  it('sin promo del correo y «Ir a mi biblioteca» una vez aunque también esté recortado', async () => {
    Object.assign(process.env, EMAIL_ENV)
    h.pref.mockResolvedValue({ weekly: false, consentVersion: null, consentedAt: null, optinRequestedAt: null, confirmedEmailHash: null })
    h.calendar.mockResolvedValue({ ...RESULT, events: EVENTS.filter((e) => e.type === 'tv'), candidates: 60, checked: 40 })
    const { container } = await renderCalendar({ type: 'movie' })
    expect(screen.queryByRole('complementary')).toBeNull()
    expect(screen.getAllByRole('link', { name: 'calendar.libraryCta' })).toHaveLength(1)
    // El aviso de recortado sigue, sin su enlace.
    const info = container.querySelector('[data-sala-notice="info"]') as HTMLElement
    expect(info).toHaveTextContent('calendar.truncatedChecked(40,60)')
    expect(within(info).queryByRole('link')).toBeNull()
  })

  it('con fechas y filtro, la promo y el enlace del recortado siguen', async () => {
    Object.assign(process.env, EMAIL_ENV)
    h.pref.mockResolvedValue({ weekly: false, consentVersion: null, consentedAt: null, optinRequestedAt: null, confirmedEmailHash: null })
    h.calendar.mockResolvedValue({ ...RESULT, candidates: 60, checked: 40 })
    await renderCalendar({ type: 'tv' })
    expect(screen.getByRole('complementary', { name: 'calendar.emailPromoTitle' })).toBeInTheDocument()
    expect(screen.getAllByRole('link', { name: 'calendar.libraryCta' })).toHaveLength(1)
  })
})

describe('esqueleto de «Sala» (loading.tsx)', () => {
  it('rótulo, filtro, un día y cuatro filas; la carga se anuncia una vez', async () => {
    const { container } = render((await CalendarLoading()) as ReactElement)
    const main = container.querySelector('main[data-sala-calendar-skeleton]')!
    expect(main).not.toHaveAttribute('aria-busy')
    expect(screen.getAllByRole('status')).toHaveLength(1)
    expect(screen.getByRole('status')).toHaveTextContent('calendar.loading')
    expect(main.querySelectorAll('[data-sala-card-skeleton="row"]')).toHaveLength(4)
  })

  it('con SALA_CALENDARIO=0, el de hoy', async () => {
    process.env.SALA_CALENDARIO = '0'
    const { container } = render((await CalendarLoading()) as ReactElement)
    expect(container.querySelector('[data-sala-calendar-skeleton]')).toBeNull()
  })
})
