// ============================================================
// KULTURA — HTML de la barra inferior, los pies, los paneles de los menús de
// la cabecera y los colores del navegador (caracterización, fase 8.5 M3).
//
// Fija lo que pintan hoy para que la bandera `SALA_MARCA` apagada los deje
// EXACTAMENTE igual. La instantánea se sacó antes de tocarlos: si cambia con
// la bandera apagada, algo de «Sala» se ha colado.
// ============================================================

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, fireEvent } from '@testing-library/react'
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
vi.mock('@/components/layout/UnreadChatProvider', () => ({ useUnreadChat: () => ({ unreadCount: 4 }) }))
vi.mock('@/lib/supabase/client', () => ({ createClient: () => ({ auth: { signOut: vi.fn() } }) }))
vi.mock('@/lib/push/client', () => ({ unsubscribeCurrentDevice: vi.fn() }))
vi.mock('@/lib/import/import-storage', () => ({ clearAllProgress: vi.fn() }))
vi.mock('@/components/layout/LanguageSwitcher', () => ({
  LanguageSwitcher: ({ labelledBy }: { labelledBy: string }) => <span data-language-switcher={labelledBy} />,
}))

import { BottomNav } from '@/components/layout/BottomNav'
import { AppFooter } from '@/components/layout/AppFooter'
import { Footer } from '@/components/layout/Footer'
import { SocialMenu } from '@/components/layout/SocialMenu'
import { AvatarDropdown } from '@/components/layout/AvatarDropdown'
import { SHELL_VIEWPORT } from '@/i18n/metadata'
import manifest from '@/app/manifest'

const withIntl = (node: ReactNode) => (
  <NextIntlClientProvider locale="es" messages={es} timeZone="Europe/Madrid">
    {node}
  </NextIntlClientProvider>
)

/** Los `useId` cambian entre renders: se normalizan. */
const stable = (html: string) => html.replace(/«r[0-9a-z]+»|:r[0-9a-z]+:/g, 'ID')

const ENV = process.env.SALA_MARCA
beforeEach(() => {
  h.pathname = '/chat'
  delete process.env.SALA_MARCA
})
afterEach(() => {
  if (ENV === undefined) delete process.env.SALA_MARCA
  else process.env.SALA_MARCA = ENV
})

describe('armazón de hoy (SALA_MARCA apagada)', () => {
  it('barra inferior, en Biblioteca', () => {
    h.pathname = '/library'
    expect(renderToStaticMarkup(withIntl(<BottomNav username="ana" />))).toMatchSnapshot()
  })

  it('pie de la app con sesión', async () => {
    expect(renderToStaticMarkup(withIntl(await AppFooter()))).toMatchSnapshot()
  })

  it('pie público', async () => {
    const html = renderToStaticMarkup(withIntl(await Footer()))
    expect(html.replace(/© \d{4}/, '© AAAA')).toMatchSnapshot()
  })

  it('panel de Social abierto, en Mensajes y con 4 sin leer', () => {
    const { container, getByRole } = render(withIntl(<SocialMenu />))
    fireEvent.click(getByRole('button'))
    expect(stable(container.innerHTML)).toMatchSnapshot()
  })

  it('panel de la cuenta abierto, en Ajustes', () => {
    h.pathname = '/settings'
    const { container, getByRole } = render(
      withIntl(<AvatarDropdown username="ana" avatarColor="#c46a3a" avatarInitials="AN" avatarIcon={null} />),
    )
    fireEvent.click(getByRole('button'))
    expect(stable(container.innerHTML)).toMatchSnapshot()
  })

  it('colores del navegador y del manifest', () => {
    const m = manifest()
    expect({ themeColor: SHELL_VIEWPORT.themeColor, colorScheme: SHELL_VIEWPORT.colorScheme, background: m.background_color, theme: m.theme_color }).toMatchSnapshot()
  })
})
