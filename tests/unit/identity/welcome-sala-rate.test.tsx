// ============================================================
// KULTURA — Fase 8.5 En4: puntuar y recomendaciones de la bienvenida en
// «Sala» (SALA_ENTRADA). Los recorridos (guardar notas, saltar, terminar) los
// cubre `welcome-flow.test.tsx` con las dos pieles; aquí, lo que solo tiene
// «Sala»: rejilla, tarjeta, estrellas, contador, filtro, importar y «Para ti».
// ============================================================

import { render, screen, fireEvent, waitFor, within } from '@testing-library/react'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { useState, type ReactNode } from 'react'

const h = vi.hoisted(() => ({ replace: vi.fn() }))

vi.mock('next-intl', () => {
  const t = (key: string, values?: Record<string, unknown>) =>
    values ? `${key}:${JSON.stringify(values)}` : key
  t.rich = (key: string, values: Record<string, (c: ReactNode) => ReactNode>) => (
    <>
      {key}
      {Object.entries(values).map(([name, fn]) => (
        <span key={name}>{fn(name)}</span>
      ))}
    </>
  )
  return { useTranslations: () => t }
})
vi.mock('next/navigation', () => ({ useRouter: () => ({ replace: h.replace, push: vi.fn() }) }))
vi.mock('@/i18n/navigation', () => ({
  Link: ({ href, children, ...rest }: { href: string; children: ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}))
vi.mock('@/lib/supabase/lazy', () => ({ getSupabase: async () => ({ auth: { signOut: vi.fn(async () => ({ error: null })) } }) }))
vi.mock('@/lib/push/client', () => ({ unsubscribeCurrentDevice: vi.fn(async () => undefined) }))
vi.mock('@/components/media/PosterImage', () => ({ PosterImage: () => null }))
vi.mock('@/components/home/AiRecommendations', () => ({
  AiRecommendations: () => <section aria-label="ai-recs-stub" />,
}))
// El importador de verdad lo prueban `sala-import.test.tsx`: aquí, lo que la bienvenida le pasa y lo que hace con lo importado.
const imp = vi.hoisted(() => ({ props: null as null | Record<string, unknown> }))
vi.mock('@/components/settings/sala/import/SalaImportFlow', () => ({
  SalaImportFlow: (props: { onFinished: (n: number) => void }) => {
    imp.props = props
    return (
      <button type="button" onClick={() => props.onFinished(3)}>
        import-stub
      </button>
    )
  },
}))
// En4: en «Sala», el «Para ti» de Inicio (`SalaHomeForYou`).
vi.mock('@/components/home/sala/SalaHomeForYou', () => ({
  SalaHomeForYou: () => <section aria-label="ai-recs-stub" />,
}))


import { SalaWelcomeFlow } from '@/components/welcome/sala/SalaWelcomeFlow'
import { SalaRateStars } from '@/components/welcome/sala/SalaRateStars'
import { pickStarterTitles, STARTER_RATE_COUNT } from '@/lib/recommendations/starter-titles'

type Props = Parameters<typeof SalaWelcomeFlow>[0]

const IMPORT_MESSAGES = { welcome: { title: 'import.title', body: 'import.body', open: 'import.open', close: 'import.close' } }

/** Puntuar primero (términos ya aceptados): la bienvenida empieza en puntuar. */
function renderRate(props: Partial<Props> = {}) {
  return render(
    <SalaWelcomeFlow
      locale="es"
      next="/es/home"
      currentUsername="u_3f9a1c"
      suggestChange
      needsTerms={false}
      importMessages={IMPORT_MESSAGES}
      userId="u1"
      {...props}
    />
  )
}

beforeEach(() => {
  vi.clearAllMocks()
  window.scrollTo = vi.fn() as unknown as typeof window.scrollTo
  global.fetch = vi.fn().mockImplementation(async () => new Response(JSON.stringify({ data: null, success: true }), { status: 200 }))
})

describe('bienvenida en «Sala»: puntuar (En4)', () => {
  it('rejilla de obras de «Sala» (2/3/5 columnas) con una tarjeta por título, sin pegatinas', () => {
    renderRate()
    const list = screen.getByRole('list', { name: 'rateTitle' })
    expect(list).toHaveAttribute('data-sala-list', 'grid')
    expect(list.className).toMatch(/grid-cols-2.*sm:grid-cols-3.*lg:grid-cols-5/)
    expect(within(list).getAllByRole('listitem')).toHaveLength(STARTER_RATE_COUNT)
    expect(list.querySelector('.shadow-sticker, .rounded-pill, .bg-accent-lime')).toBeNull()
    expect(screen.getByText('welcomeBadge').tagName).toBe('P')
  })

  it('cada tarjeta: póster de adorno, título, formato en palabras y año, y sus estrellas', () => {
    renderRate()
    const first = pickStarterTitles([])[0]
    const tile = document.querySelector(`[data-sala-rate-tile="${first.id}"]`) as HTMLElement
    expect(tile.querySelector('p.line-clamp-2')).toHaveTextContent(first.title.es)
    expect(within(tile).getByText(`formats.${first.type}${first.year ? ` · ${first.year}` : ''}`)).toBeInTheDocument()
    for (const img of tile.querySelectorAll('img')) expect(img).toHaveAttribute('alt', '')
    expect(within(tile).getByRole('radiogroup', { name: `rateLabel:{"title":"${first.title.es}"}` })).toBeInTheDocument()
    expect(tile.querySelector('[data-sala-rate-score]')).toBeNull()
  })

  it('la nota puesta se ve como texto «★ 4» y el contador (un `status`) sube', () => {
    renderRate()
    const count = document.querySelector('[data-sala-rate-count]') as HTMLElement
    expect(count).toHaveAttribute('role', 'status')
    expect(count).toHaveTextContent('rateProgress:{"count":0,"min":3}')
    const group = screen.getAllByRole('radiogroup')[0]
    fireEvent.click(within(group).getByRole('radio', { name: 'stars:{"count":4}' }))
    const tile = group.closest('[data-sala-rate-tile]') as HTMLElement
    expect(tile.querySelector('[data-sala-rate-score]')).toHaveTextContent('★ 4')
    expect(tile.querySelector('[data-sala-rate-score]')).toHaveAttribute('aria-hidden', 'true')
    expect(count).toHaveTextContent('rateProgress:{"count":1,"min":3}')
  })

  it('«Ver mis recomendaciones» sin las notas: `aria-disabled` con su motivo, y no avanza', () => {
    renderRate()
    const next = screen.getByRole('button', { name: 'toRecommendations' })
    expect(next).toHaveAttribute('aria-disabled', 'true')
    expect(next).toHaveAccessibleDescription('rateMinHint:{"min":3}')
    fireEvent.click(next)
    expect(screen.getByRole('heading', { level: 1, name: 'rateTitle' })).toBeInTheDocument()
  })

  it('formatos como filtro con los botones de Descubrir: elegir uno pone sus títulos primero', () => {
    renderRate()
    const filter = screen.getByRole('group', { name: 'formatsTitle' })
    const games = within(filter).getByRole('button', { name: 'formats.game' })
    fireEvent.click(games)
    expect(games).toHaveAttribute('aria-pressed', 'true')
    const first = pickStarterTitles(['game'])[0]
    expect(screen.getAllByRole('radiogroup')[0]).toHaveAccessibleName(`rateLabel:{"title":"${first.title.es}"}`)
  })

  it('«¿Vienes de otra app?» va después de las obras, cerrado', () => {
    renderRate()
    const list = screen.getByRole('list', { name: 'rateTitle' })
    const panel = screen.getByRole('region', { name: 'import.title' })
    expect(list.compareDocumentPosition(panel) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(within(panel).getByRole('button', { name: 'import.open' })).toHaveAttribute('aria-expanded', 'false')
  })

  it('importar: el panel abre el importador compacto, el botón no cambia de nombre y lo importado cuenta como notas (F-26)', async () => {
    renderRate()
    const panel = screen.getByRole('region', { name: 'import.title' })
    const toggle = within(panel).getByRole('button', { name: 'import.open' })
    fireEvent.click(toggle)
    expect(toggle).toHaveAttribute('aria-expanded', 'true')
    expect(toggle).toHaveAccessibleName('import.open')
    fireEvent.click(await within(panel).findByRole('button', { name: 'import-stub' }))
    expect(imp.props).toMatchObject({ compact: true, isDemo: false, userId: 'u1' })
    await waitFor(() => expect(screen.getByRole('button', { name: 'toRecommendations' })).not.toHaveAttribute('aria-disabled'))
  })

  it('recomendaciones: el «Para ti» de «Sala» y, al final del recorrido, «Continuar» al nombre', async () => {
    renderRate()
    fireEvent.click(screen.getByRole('button', { name: 'skipStep' }))
    const heading = await screen.findByRole('heading', { level: 1, name: 'recsTitle' })
    await waitFor(() => expect(heading).toHaveFocus())
    expect(heading).toHaveAccessibleDescription(/stepOf:\{"current":2,"total":3\}.*steps\.recs/)
    expect(screen.getByLabelText('ai-recs-stub')).toBeInTheDocument()
    expect(screen.getByText('recsBodyNoRatings')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'continue' }))
    await screen.findByRole('heading', { level: 1, name: 'nameTitle' })
  })

  it('orden de siempre (casilla): las recomendaciones son el último paso y terminan', async () => {
    renderRate({ needsTerms: true })
    fireEvent.click(screen.getByRole('checkbox'))
    fireEvent.click(screen.getByRole('button', { name: 'continue' }))
    await screen.findByRole('heading', { name: 'formatsTitle' })
    fireEvent.click(screen.getByRole('button', { name: 'continueAll' }))
    await screen.findByRole('heading', { name: 'rateTitle' })
    expect(screen.queryByRole('group', { name: 'formatsTitle' })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'skipStep' }))
    await screen.findByRole('heading', { name: 'recsTitle' })
    fireEvent.click(screen.getByRole('button', { name: 'finish' }))
    await waitFor(() => expect(h.replace).toHaveBeenCalledWith('/es/home'))
  })

  it('fallo al terminar saltando desde puntuar: el aviso, encima de sus botones', async () => {
    global.fetch = vi.fn().mockImplementation(async () => new Response(JSON.stringify({ success: false, error: { code: 'internal', message: 'x' } }), { status: 500 }))
    renderRate()
    fireEvent.click(screen.getByRole('button', { name: 'skipAll' }))
    const notice = (await screen.findByText('finishError')).closest('[data-sala-notice]') as HTMLElement
    const step = document.querySelector('[data-sala-welcome-step="rate"]') as HTMLElement
    expect(step).toContainElement(notice)
    expect(notice.compareDocumentPosition(screen.getByRole('button', { name: 'skipStep' })) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })
})

describe('SalaRateStars', () => {
  function Stars({ initial = 0 }: { initial?: number }) {
    const [value, setValue] = useState(initial)
    return <SalaRateStars value={value} onChange={setValue} label="nota" />
  }

  it('una sola parada de Tab: la estrella puesta o, sin nota, la primera', () => {
    const { unmount } = render(<Stars />)
    let radios = screen.getAllByRole('radio')
    expect(radios.map((r) => r.tabIndex)).toEqual([0, -1, -1, -1, -1])
    unmount()
    render(<Stars initial={3} />)
    radios = screen.getAllByRole('radio')
    expect(radios.map((r) => r.tabIndex)).toEqual([-1, -1, 0, -1, -1])
  })

  it('flechas, Inicio y Fin cambian la nota, su `aria-checked` y el foco', () => {
    render(<Stars />)
    const radios = () => screen.getAllByRole('radio')
    const checked = () => radios().findIndex((r) => r.getAttribute('aria-checked') === 'true') + 1
    fireEvent.keyDown(radios()[0], { key: 'ArrowRight' })
    expect(checked()).toBe(1)
    expect(radios()[0]).toHaveFocus()
    fireEvent.keyDown(radios()[0], { key: 'ArrowRight' })
    expect(checked()).toBe(2)
    fireEvent.keyDown(radios()[1], { key: 'End' })
    expect(checked()).toBe(5)
    expect(radios()[4]).toHaveFocus()
    fireEvent.keyDown(radios()[4], { key: 'ArrowLeft' })
    expect(checked()).toBe(4)
    fireEvent.keyDown(radios()[3], { key: 'Home' })
    expect(checked()).toBe(1)
    expect(radios()[0]).toHaveFocus()
  })

  it('sin nota, bajar (← o ↓) no pone ninguna', () => {
    render(<Stars />)
    const first = screen.getAllByRole('radio')[0]
    fireEvent.keyDown(first, { key: 'ArrowLeft' })
    fireEvent.keyDown(first, { key: 'ArrowDown' })
    expect(screen.getAllByRole('radio').filter((r) => r.getAttribute('aria-checked') === 'true')).toHaveLength(0)
  })

  it('estrellas de 24 px o más de alto y ancho (2.5.8), por clase', () => {
    render(<Stars />)
    for (const r of screen.getAllByRole('radio')) expect(r.className).toMatch(/h-11 w-\[26px\]/)
  })
})
