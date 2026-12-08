// ============================================================
// KULTURA — Fase 8.5 En3: instantánea de la bienvenida de hoy, la que se ve
// con SALA_ENTRADA apagada. La versión en «Sala» no puede cambiarle ni una
// clase. Pasos: nombre con la casilla (alta con Google), formatos, puntuar
// primero, el nombre al final, solo la casilla (En0a) y el fallo al terminar.
// ============================================================

import { render, screen, fireEvent } from '@testing-library/react'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import type { ReactNode } from 'react'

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
vi.mock('next/navigation', () => ({ useRouter: () => ({ replace: vi.fn(), push: vi.fn() }) }))
vi.mock('@/i18n/navigation', () => ({
  Link: ({ href, children, ...rest }: { href: string; children: ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}))
vi.mock('@/lib/supabase/lazy', () => ({ getSupabase: async () => ({ auth: { signOut: vi.fn() } }) }))
vi.mock('@/lib/push/client', () => ({ unsubscribeCurrentDevice: vi.fn(async () => undefined) }))
vi.mock('@/components/media/PosterImage', () => ({ PosterImage: () => null }))
vi.mock('@/components/home/AiRecommendations', () => ({
  AiRecommendations: () => <section aria-label="ai-recs-stub" />,
}))

import { WelcomeFlow } from '@/app/[locale]/welcome/WelcomeFlow'

type Props = Parameters<typeof WelcomeFlow>[0]

function renderFlow(props: Partial<Props> = {}) {
  return render(<WelcomeFlow locale="es" next="/es/home" currentUsername="u_3f9a1c" suggestChange needsTerms {...props} />)
}

beforeEach(() => {
  window.scrollTo = vi.fn() as unknown as typeof window.scrollTo
  global.fetch = vi.fn().mockImplementation(async () => new Response(JSON.stringify({ data: null, success: true }), { status: 200 }))
})

describe('WelcomeFlow de hoy (SALA_ENTRADA apagada)', () => {
  it('nombre con la casilla (alta con Google)', () => {
    const { container } = renderFlow()
    expect(container.innerHTML).toMatchSnapshot()
  })

  it('nombre con errores', async () => {
    const { container } = renderFlow()
    fireEvent.change(screen.getByLabelText('nameLabel'), { target: { value: 'a' } })
    fireEvent.click(screen.getByRole('button', { name: 'continue' }))
    await screen.findByText('nameInvalid')
    expect(container.innerHTML).toMatchSnapshot()
  })

  it('formatos, con uno elegido', async () => {
    const { container } = renderFlow()
    fireEvent.click(screen.getByRole('checkbox'))
    fireEvent.click(screen.getByRole('button', { name: 'continue' }))
    await screen.findByRole('heading', { name: 'formatsTitle' })
    fireEvent.click(screen.getByRole('button', { name: 'formats.anime' }))
    expect(container.innerHTML).toMatchSnapshot()
  })

  it('puntuar primero', () => {
    const { container } = renderFlow({ needsTerms: false })
    expect(container.innerHTML).toMatchSnapshot()
  })

  it('el nombre al final', async () => {
    const { container } = renderFlow({ needsTerms: false, suggestChange: false, currentUsername: 'cinefila', currentAvatarIcon: 'cat' })
    fireEvent.click(screen.getByRole('button', { name: 'skipStep' }))
    fireEvent.click(await screen.findByRole('button', { name: 'continue' }))
    await screen.findByRole('heading', { name: 'nameTitle' })
    expect(container.innerHTML).toMatchSnapshot()
  })

  it('solo la casilla (En0a)', () => {
    const { container } = renderFlow({ termsOnly: true, suggestChange: false, currentUsername: 'cinefila' })
    expect(container.innerHTML).toMatchSnapshot()
  })

  it('fallo al terminar desde las recomendaciones', async () => {
    const { container } = renderFlow({ needsTerms: false })
    fireEvent.click(screen.getByRole('button', { name: 'skipStep' }))
    await screen.findByRole('heading', { name: 'recsTitle' })
    global.fetch = vi.fn().mockImplementation(async () => new Response(JSON.stringify({ success: false, error: { code: 'internal', message: 'x' } }), { status: 500 }))
    fireEvent.click(screen.getByRole('button', { name: 'skipAll' }))
    await screen.findByText('finishError')
    expect(container.innerHTML).toMatchSnapshot()
  })

  it('fallo al terminar', async () => {
    global.fetch = vi.fn().mockImplementation(async () => new Response(JSON.stringify({ success: false, error: { code: 'internal', message: 'x' } }), { status: 500 }))
    const { container } = renderFlow({ needsTerms: false })
    fireEvent.click(screen.getByRole('button', { name: 'skipAll' }))
    await screen.findByText('finishError')
    expect(container.innerHTML).toMatchSnapshot()
  })
})
