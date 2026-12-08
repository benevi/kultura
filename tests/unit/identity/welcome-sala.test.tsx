// ============================================================
// KULTURA — Fase 8.5 En3: la bienvenida en «Sala» (SALA_ENTRADA).
// Cabecera, progreso con texto, nombre y formatos. Lo que hace (guardar,
// saltar, terminar) lo cubren los recorridos de `welcome-flow.test.tsx`, que
// corren con las dos pieles; aquí, lo que solo tiene «Sala».
// ============================================================

import { render, screen, fireEvent, waitFor, within } from '@testing-library/react'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import type { ReactNode } from 'react'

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
// En4: en «Sala», el «Para ti» de Inicio (`SalaHomeForYou`).
vi.mock('@/components/home/sala/SalaHomeForYou', () => ({
  SalaHomeForYou: () => <section aria-label="ai-recs-stub" />,
}))

import { SalaWelcomeFlow } from '@/components/welcome/sala/SalaWelcomeFlow'
import { WELCOME_FORMATS } from '@/app/[locale]/welcome/FormatChips'

type Props = Parameters<typeof SalaWelcomeFlow>[0]

function renderSala(props: Partial<Props> = {}) {
  return render(<SalaWelcomeFlow locale="es" next="/es/home" currentUsername="u_3f9a1c" suggestChange needsTerms {...props} />)
}

const progress = () => document.querySelector('[data-sala-welcome-progress]') as HTMLElement

beforeEach(() => {
  vi.clearAllMocks()
  window.scrollTo = vi.fn() as unknown as typeof window.scrollTo
  global.fetch = vi.fn().mockImplementation(async () => new Response(JSON.stringify({ data: null, success: true }), { status: 200 }))
})

describe('bienvenida en «Sala»: armazón', () => {
  it('cabecera con el logo y «Saltar» como botón; `main` con id para el salto', () => {
    renderSala()
    const header = screen.getByRole('banner')
    expect(header.querySelector('svg')).not.toBeNull()
    expect(within(header).getByRole('button', { name: 'skipAll' })).toBeInTheDocument()
    expect(screen.getByRole('main')).toHaveAttribute('id', 'main')
    // Nada de la piel de hoy: ni tarjeta ni pegatina girada.
    expect(document.querySelector('.shadow-sticker, .rounded-pill, .bg-accent-lime')).toBeNull()
  })

  it('A20: el progreso es texto a la vista («Paso 1 de 4 · Tu nombre»), sin `nav`', () => {
    renderSala()
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument()
    const line = progress().querySelector('p') as HTMLElement
    expect(line).not.toHaveClass('sr-only')
    expect(line).toHaveTextContent('stepOf:{"current":1,"total":4}')
    expect(line).toHaveTextContent('steps.name')
    // Los segmentos son adorno: el texto ya lo dice.
    expect(progress().querySelector('ol')).toHaveAttribute('aria-hidden', 'true')
  })

  it('los pasos hechos llevan la marca; el actual y los que faltan, no', async () => {
    renderSala()
    expect(progress().querySelectorAll('li svg')).toHaveLength(0)
    fireEvent.click(screen.getByRole('checkbox'))
    fireEvent.click(screen.getByRole('button', { name: 'continue' }))
    await screen.findByRole('heading', { name: 'formatsTitle' })
    const items = progress().querySelectorAll('li')
    expect(items[0].querySelector('svg')).not.toBeNull()
    expect(items[1].querySelector('svg')).toBeNull()
    expect(progress().querySelector('p')).toHaveTextContent('steps.formats')
  })

  it('solo la casilla (En0a): sin progreso ni «Saltar», con «Cerrar sesión»', () => {
    renderSala({ termsOnly: true, suggestChange: false, currentUsername: 'cinefila' })
    expect(progress()).toBeNull()
    expect(screen.queryByRole('button', { name: 'skipAll' })).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 1, name: 'termsOnlyTitle' })).toHaveFocus()
    expect(screen.getByRole('button', { name: 'signOut' })).toBeInTheDocument()
    expect(screen.queryByLabelText('nameLabel')).not.toBeInTheDocument()
  })
})

describe('bienvenida en «Sala»: nombre', () => {
  it('«Ya estás dentro» sin pegatina en el primer paso; campo con contador y tope de 20', () => {
    renderSala()
    expect(screen.getByText('welcomeBadge').tagName).toBe('P')
    const input = screen.getByLabelText('nameLabel')
    expect(input).toHaveAttribute('maxLength', '20')
    expect(screen.getByText('nameCounter:{"count":0,"max":20}')).toBeInTheDocument()
    fireEvent.change(input, { target: { value: 'pepa' } })
    expect(screen.getByText('nameCounter:{"count":4,"max":20}')).toBeInTheDocument()
  })

  it('el personaje es un grupo de radios con su ayuda (Q12)', () => {
    renderSala()
    const group = screen.getByRole('group', { name: 'chooseCharacter' })
    expect(group).toHaveAccessibleDescription('characterHint')
    expect(within(group).getByRole('radio', { name: 'chooseCharacterNone' })).toBeChecked()
  })

  it('casilla de «Sala» con la primera capa (A23), obligatoria', async () => {
    renderSala()
    const box = screen.getByRole('checkbox')
    expect(box).toBeRequired()
    expect(document.querySelector('[data-first-layer]')).toHaveTextContent('privacyFirstLayer')
    fireEvent.click(screen.getByRole('button', { name: 'continue' }))
    await waitFor(() => expect(box).toHaveAttribute('aria-invalid', 'true'))
    expect(global.fetch).not.toHaveBeenCalled()
  })

  it('con el nombre al final no hay «Ya estás dentro» ni «Saltar»; su botón termina', async () => {
    renderSala({ needsTerms: false })
    fireEvent.click(screen.getByRole('button', { name: 'skipStep' }))
    fireEvent.click(await screen.findByRole('button', { name: 'continue' }))
    await screen.findByRole('heading', { name: 'nameTitle' })
    expect(screen.queryByText('welcomeBadge')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'skipAll' })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'finish' }))
    await waitFor(() => expect(h.replace).toHaveBeenCalledWith('/es/home'))
  })
})

describe('bienvenida en «Sala»: formatos', () => {
  async function toFormats() {
    renderSala()
    fireEvent.click(screen.getByRole('checkbox'))
    fireEvent.click(screen.getByRole('button', { name: 'continue' }))
    return screen.findByRole('heading', { level: 1, name: 'formatsTitle' })
  }

  it('el foco va al `h1` del paso nuevo, que lleva el progreso como descripción', async () => {
    const heading = await toFormats()
    await waitFor(() => expect(heading).toHaveFocus())
    expect(heading).toHaveAccessibleDescription(/stepOf:\{"current":2,"total":4\}.*steps\.formats/)
  })

  it('el personaje no cambia mientras se guarda el nombre', async () => {
    let release: (r: Response) => void = () => undefined
    global.fetch = vi.fn().mockImplementation(() => new Promise<Response>((r) => (release = r)))
    renderSala()
    fireEvent.click(screen.getByRole('checkbox'))
    fireEvent.click(screen.getByRole('radio', { name: 'characters.robot' }))
    fireEvent.click(screen.getByRole('button', { name: 'continue' }))
    await waitFor(() => expect(global.fetch).toHaveBeenCalled())
    fireEvent.click(screen.getByRole('radio', { name: 'characters.cat' }))
    expect(screen.getByRole('radio', { name: 'characters.robot' })).toBeChecked()
    release(new Response(JSON.stringify({ data: null, success: true }), { status: 200 }))
    await screen.findByRole('heading', { name: 'formatsTitle' })
  })

  it('fallo al terminar saltando desde formatos: el aviso, encima de sus botones', async () => {
    await toFormats()
    global.fetch = vi.fn().mockImplementation(async () => new Response(JSON.stringify({ success: false, error: { code: 'internal', message: 'x' } }), { status: 500 }))
    fireEvent.click(screen.getByRole('button', { name: 'skipAll' }))
    const notice = (await screen.findByText('finishError')).closest('[data-sala-notice]') as HTMLElement
    const step = document.querySelector('[data-sala-welcome-step="formats"]') as HTMLElement
    expect(step).toContainElement(notice)
    const back = screen.getByRole('button', { name: 'back' })
    expect(notice.compareDocumentPosition(back) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('los botones de Descubrir: `aria-pressed`, icono y, encendido, la marca', async () => {
    await toFormats()
    const buttons = WELCOME_FORMATS.map(({ type }) => screen.getByRole('button', { name: `formats.${type}` }))
    expect(buttons).toHaveLength(7)
    for (const b of buttons) {
      expect(b).toHaveAttribute('aria-pressed', 'false')
      expect(b.querySelectorAll('svg')).toHaveLength(1)
    }
    expect(screen.getByRole('button', { name: 'continueAll' })).toBeInTheDocument()
    fireEvent.click(buttons[2])
    expect(buttons[2]).toHaveAttribute('aria-pressed', 'true')
    expect(buttons[2].querySelectorAll('svg')).toHaveLength(2)
    expect(screen.getByRole('button', { name: 'continue' })).toBeInTheDocument()
    fireEvent.click(buttons[2])
    expect(buttons[2]).toHaveAttribute('aria-pressed', 'false')
  })

  it('«Atrás» vuelve al nombre con el foco en su `h1`', async () => {
    await toFormats()
    fireEvent.click(screen.getByRole('button', { name: 'back' }))
    const heading = await screen.findByRole('heading', { level: 1, name: 'nameTitle' })
    await waitFor(() => expect(heading).toHaveFocus())
  })
})

describe('bienvenida en «Sala»: fallo al terminar (A12)', () => {
  it('aviso de «Sala» con «Seguir igualmente»', async () => {
    global.fetch = vi.fn().mockImplementation(async () => new Response(JSON.stringify({ success: false, error: { code: 'internal', message: 'x' } }), { status: 500 }))
    renderSala({ needsTerms: false })
    fireEvent.click(screen.getByRole('button', { name: 'skipAll' }))
    const notice = (await screen.findByText('finishError')).closest('[data-sala-notice]') as HTMLElement
    expect(notice).toHaveAttribute('data-sala-notice', 'error')
    fireEvent.click(within(notice).getByRole('button', { name: 'finishAnyway' }))
    expect(h.replace).toHaveBeenCalledWith('/es/home')
  })
})
