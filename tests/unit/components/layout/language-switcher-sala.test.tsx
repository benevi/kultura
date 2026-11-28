// Fase 8.5 M3: el selector de idioma del panel de la cuenta en «Sala».
import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { NextIntlClientProvider } from 'next-intl'
import es from '../../../../messages/es.json'

vi.mock('@/i18n/navigation', () => ({
  usePathname: () => '/settings',
  useRouter: () => ({ replace: vi.fn() }),
}))

import { LanguageSwitcher } from '@/components/layout/LanguageSwitcher'

describe('LanguageSwitcher en «Sala»', () => {
  it('segmentado de «Sala»: el elegido con aria-pressed y en tinta invertida, sin pastilla', () => {
    const { container } = render(
      <NextIntlClientProvider locale="es" messages={es} timeZone="Europe/Madrid">
        <LanguageSwitcher skin="sala" />
      </NextIntlClientProvider>,
    )
    const group = screen.getByRole('group', { name: es.nav.language })
    const es_ = screen.getByRole('button', { name: 'Español' })
    const en = screen.getByRole('button', { name: 'English' })
    expect(es_).toHaveAttribute('aria-pressed', 'true')
    expect(en).toHaveAttribute('aria-pressed', 'false')
    expect(es_.className).toMatch(/bg-sala-ink/)
    expect(en).toHaveAttribute('lang', 'en')
    expect(group.className).toMatch(/border-sala-ink/)
    expect(container.innerHTML).not.toMatch(/accent-positive|rounded-full|style=/)
  })
})
