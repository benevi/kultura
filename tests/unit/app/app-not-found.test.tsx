// 404 de la zona con sesión: con «Sala» o sin ella, un `main`, un `h1` y la
// salida a Inicio (no a la portada pública).
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'

const { sala } = vi.hoisted(() => ({ sala: vi.fn() }))
vi.mock('@/lib/flags/sala', () => ({ salaMarcaEnabled: sala }))
vi.mock('next-intl/server', () => ({
  getLocale: async () => 'es',
  getTranslations: async () => (key: string) => key,
}))
vi.mock('@/components/layout/sala/SalaNotFoundLazy', async () => ({
  SalaNotFoundLazy: (await import('@/components/layout/sala/SalaNotFound')).SalaNotFound,
}))
vi.mock('@/i18n/navigation', () => ({
  Link: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => <a href={`/es${href}`} {...rest}>{children}</a>,
}))

import AppNotFound from '@/app/[locale]/(app)/not-found'

beforeEach(() => sala.mockReset())

describe('404 de la zona con sesión', () => {
  it.each([true, false])('sala=%s: main, h1 y enlace a Inicio', async (on) => {
    sala.mockResolvedValue(on)
    const { container } = render(await AppNotFound())
    expect(screen.getAllByRole('main')).toHaveLength(1)
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('notFoundTitle')
    expect(screen.getByRole('link', { name: 'goHome' })).toHaveAttribute('href', '/es/home')
    expect(screen.getByRole('link', { name: 'notFoundSearch' })).toHaveAttribute('href', '/es/search')
    expect(container.querySelector('[data-sala-not-found]') !== null).toBe(on)
  })
})
