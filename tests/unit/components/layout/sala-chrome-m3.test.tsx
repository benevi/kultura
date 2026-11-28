// ============================================================
// Fase 8.5 · M3 — barra inferior, pies, paneles de los menús y colores del
// navegador en «Sala» (bandera `SALA_MARCA`).
//   - la barra: la pestaña actual con `aria-current` y una barra de tinta (no
//     solo color), sin las clases de hoy;
//   - los paneles: filas de «Sala», la actual marcada, el contador también en
//     texto para el lector;
//   - los pies: el de la app con `sala`, el público solo con `SALA_MARCA=1`;
//   - `themeColor` y el manifest: el fondo de «Sala» solo con `1`.
// ============================================================

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, fireEvent, screen, within } from '@testing-library/react'
import { renderToStaticMarkup } from 'react-dom/server'
import { NextIntlClientProvider, createTranslator } from 'next-intl'
import type { ReactNode } from 'react'
import es from '../../../../messages/es.json'

const h = vi.hoisted(() => ({ pathname: '/chat' }))

vi.mock('@/i18n/navigation', () => ({
  Link: ({ href, children, ...rest }: { href: string; children?: ReactNode }) => (
    <a href={`/es${href}`} {...rest}>
      {children}
    </a>
  ),
  usePathname: () => h.pathname,
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
}))
vi.mock('next-intl/server', () => ({
  getLocale: vi.fn(async () => 'es'),
  getTranslations: vi.fn(async (opts: { namespace?: string } | string) =>
    createTranslator({ locale: 'es', messages: es, namespace: (typeof opts === 'string' ? opts : opts?.namespace) as 'auth' }),
  ),
}))
vi.mock('next/dynamic', () => ({ default: () => () => null }))
vi.mock('@/components/layout/UnreadChatProvider', () => ({ useUnreadChat: () => ({ unreadCount: 4 }) }))
vi.mock('@/lib/supabase/client', () => ({ createClient: () => ({ auth: { signOut: vi.fn() } }) }))
vi.mock('@/lib/push/client', () => ({ unsubscribeCurrentDevice: vi.fn() }))
vi.mock('@/lib/import/import-storage', () => ({ clearAllProgress: vi.fn() }))
vi.mock('@/components/layout/LanguageSwitcher', () => ({ LanguageSwitcher: () => <span data-language-switcher="" /> }))

import { BottomNav } from '@/components/layout/BottomNav'
import { AppFooter } from '@/components/layout/AppFooter'
import { Footer } from '@/components/layout/Footer'
import { SocialMenu } from '@/components/layout/SocialMenu'
import { AvatarDropdown } from '@/components/layout/AvatarDropdown'
import { shellViewport, SHELL_VIEWPORT, SALA_BACKGROUND_HEX, SURFACE_BASE_HEX } from '@/i18n/metadata'
import manifest from '@/app/manifest'

const OLD = /bg-surface-|accent-pink|rounded-full|rounded-2xl|border-surface-border/
const tNav = createTranslator({ locale: 'es', messages: es, namespace: 'nav' })

const withIntl = (node: ReactNode) => (
  <NextIntlClientProvider locale="es" messages={es} timeZone="Europe/Madrid">
    {node}
  </NextIntlClientProvider>
)

const ENV = process.env.SALA_MARCA
beforeEach(() => {
  h.pathname = '/chat'
  delete process.env.SALA_MARCA
})
afterEach(() => {
  if (ENV === undefined) delete process.env.SALA_MARCA
  else process.env.SALA_MARCA = ENV
})

describe('barra inferior en «Sala»', () => {
  it('la pestaña actual con aria-current y su barra; sin las clases de hoy', () => {
    h.pathname = '/lists/abc'
    render(withIntl(<BottomNav username="ana" skin="sala" />))
    const nav = screen.getByRole('navigation', { name: tNav('primaryNav') })
    const links = within(nav).getAllByRole('link')
    expect(links).toHaveLength(5)
    const current = links.filter((a) => a.getAttribute('aria-current') === 'page')
    expect(current).toHaveLength(1)
    expect(current[0]).toHaveAttribute('href', '/es/lists')
    expect(current[0].className).toMatch(/before:h-1/)
    expect(nav.outerHTML).not.toMatch(OLD)
  })
})

describe('paneles de los menús en «Sala»', () => {
  it('Social: filas de «Sala», la actual marcada y el contador también en texto', () => {
    render(withIntl(<SocialMenu skin="sala" />))
    fireEvent.click(screen.getByRole('button'))
    const panel = screen.getByRole('navigation', { name: tNav('social') })
    const chat = within(panel).getByRole('link', { current: 'page' })
    expect(chat).toHaveAttribute('href', '/es/chat')
    expect(chat.className).toMatch(/before:w-1/)
    expect(chat).toHaveTextContent(tNav('unreadMessages', { count: 4 }))
    expect(panel.parentElement!.outerHTML).not.toMatch(OLD)
  })

  it('cuenta: filas de «Sala», salir en rojo de «Sala», sin línea', () => {
    h.pathname = '/settings'
    const { container } = render(
      withIntl(<AvatarDropdown username="ana" avatarColor="#c46a3a" avatarInitials="AN" avatarIcon={null} skin="sala" />),
    )
    fireEvent.click(screen.getByRole('button'))
    const settings = screen.getByRole('link', { current: 'page' })
    expect(settings).toHaveAttribute('href', '/es/settings')
    const panel = container.querySelector('[id]:not(button)')!
    expect(panel.outerHTML).not.toMatch(OLD)
    expect(panel.outerHTML).toMatch(/text-sala-danger/)
  })
})

describe('pies en «Sala»', () => {
  it('el de la app con `sala`: logo, enlaces legales y atribución', async () => {
    render(withIntl(await AppFooter({ sala: true })))
    const footer = document.querySelector('[data-sala-footer]')!
    expect(footer).not.toBeNull()
    expect(within(footer as HTMLElement).getByRole('img', { name: 'Kultura' })).toBeInTheDocument()
    expect(within(footer as HTMLElement).getByRole('link', { name: es.nav.suggestions })).toHaveAttribute('href', '/es/suggestions')
    expect(within(footer as HTMLElement).getByRole('link', { name: 'TMDB' })).toBeInTheDocument()
    expect(footer.outerHTML).not.toMatch(OLD)
  })

  it('el público, solo con SALA_MARCA=1', async () => {
    process.env.SALA_MARCA = 'prueba'
    expect(renderToStaticMarkup(withIntl(await Footer()))).not.toMatch(/data-sala-footer/)
    process.env.SALA_MARCA = '1'
    const html = renderToStaticMarkup(withIntl(await Footer()))
    expect(html).toMatch(/data-sala-footer/)
    expect(html).toMatch(/href="\/es\/privacy"/)
  })
})

describe('colores del navegador', () => {
  it('apagada o en prueba, los de hoy', () => {
    for (const value of [undefined, '0', 'prueba']) {
      if (value === undefined) delete process.env.SALA_MARCA
      else process.env.SALA_MARCA = value
      expect(shellViewport()).toBe(SHELL_VIEWPORT)
      expect(manifest().theme_color).toBe(SURFACE_BASE_HEX)
      expect(manifest().background_color).toBe(SURFACE_BASE_HEX)
    }
  })

  it('con SALA_MARCA=1, el fondo de «Sala»', () => {
    process.env.SALA_MARCA = '1'
    expect(SALA_BACKGROUND_HEX).toMatch(/^#[0-9a-f]{6}$/i)
    expect(shellViewport()).toMatchObject({ themeColor: SALA_BACKGROUND_HEX, colorScheme: 'dark', viewportFit: 'cover' })
    expect(manifest().theme_color).toBe(SALA_BACKGROUND_HEX)
    expect(manifest().background_color).toBe(SALA_BACKGROUND_HEX)
  })
})
