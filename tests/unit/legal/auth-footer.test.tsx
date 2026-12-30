/**
 * A24 (En0h): pie legal de la entrada (login, contraseña nueva y bienvenida),
 * con los mismos enlaces y en el mismo orden que los demás pies, y la
 * atribución de los catálogos solo donde se ven sus datos (bienvenida).
 */
import { render, screen, within } from '@testing-library/react'
import { describe, it, expect, vi } from 'vitest'

vi.mock('next-intl/server', () => ({
  getTranslations: vi.fn(async () => Object.assign((key: string) => {
    const map: Record<string, string> = {
      'nav.label': 'Documentos legales',
      'nav.privacy': 'Privacidad',
      'nav.terms': 'Términos',
      'nav.notice': 'Aviso legal',
      'nav.accessibility': 'Accesibilidad',
      'nav.help': 'Ayuda y contacto',
    }
    return map[key] ?? key
  }, {
    rich: (_key: string, tags: Record<string, (c: string) => React.ReactNode>) => [
      tags.tmdb('TMDB'),
      tags.rawg('RAWG'),
    ],
  })),
}))

import { renderAuthFooter } from '@/components/legal/AuthFooter'

describe('renderAuthFooter', () => {
  it('es un pie con la navegación legal, con el idioma delante y en el orden de los pies', async () => {
    render(await renderAuthFooter({ locale: 'es' }))
    const footer = screen.getByRole('contentinfo')
    const nav = within(footer).getByRole('navigation', { name: 'Documentos legales' })
    expect(within(nav).getAllByRole('link').map((a) => [a.textContent, a.getAttribute('href')])).toEqual([
      ['Privacidad', '/es/privacy'],
      ['Términos', '/es/terms'],
      ['Aviso legal', '/es/legal'],
      ['Accesibilidad', '/es/accessibility'],
      ['Ayuda y contacto', '/es/help'],
    ])
    expect(screen.queryByRole('link', { name: 'RAWG' })).toBeNull()
  })

  it('con `attribution` añade la atribución de los catálogos (TMDB, RAWG…)', async () => {
    render(await renderAuthFooter({ locale: 'es', attribution: true }))
    expect(screen.getByRole('link', { name: 'RAWG' })).toHaveAttribute('href', 'https://rawg.io')
    expect(screen.getByRole('link', { name: 'TMDB' })).toHaveAttribute('href', 'https://www.themoviedb.org')
  })
})
