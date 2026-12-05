// ============================================================
// KULTURA — Páginas del correo en «Sala» (fase 8.5 Av3, SALA_AVISOS)
// `/email/confirm` y `/email/unsubscribe` sin sesión: un `h1` que dice el
// estado, el texto, el formulario POST (sin JS) con `SalaButton` cuando hay
// que pulsar, el dibujo de error en inválido, caducado y error, y salidas
// con `SalaLink`. Apagada, las de hoy (pages.test.tsx).
// ============================================================

import { LEGAL_CONTACT_EMAIL } from '@/app/.well-known/contact'
import { render, screen } from '@testing-library/react'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import type { ReactElement } from 'react'

const tr = (ns: string) => {
  const t = (key: string, values?: Record<string, unknown>) =>
    `${ns}.${key}${values ? `(${Object.values(values).join(',')})` : ''}`
  t.rich = (key: string, values: Record<string, unknown> = {}) => {
    const plain = Object.entries(values).filter(([, v]) => typeof v !== 'function')
    const tags = Object.entries(values).filter(([, v]) => typeof v === 'function') as [string, (c: string) => unknown][]
    return [`${ns}.${key}`, ...tags.map(([, fn]) => fn(plain.map(([, v]) => String(v)).join(',')))]
  }
  return t
}
const h = vi.hoisted(() => ({ locale: 'es' }))
vi.mock('next-intl/server', () => ({ getTranslations: async (ns: string) => tr(ns) }))
vi.mock('next-intl', () => ({ useTranslations: (ns: string) => tr(ns), useLocale: () => h.locale }))
vi.mock('@/i18n/navigation', () => ({
  Link: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={`/${h.locale}${href === '/' ? '' : href}`} {...rest}>
      {children}
    </a>
  ),
}))
vi.mock('@/components/layout/Header', () => ({ Header: () => <header /> }))
vi.mock('@/components/layout/Footer', () => ({ Footer: () => <footer /> }))
vi.mock('@/components/layout/sala/SalaChromeAssets', () => ({ SalaChromeAssets: () => null }))

import UnsubscribePage from '@/app/[locale]/email/unsubscribe/page'
import ConfirmPage from '@/app/[locale]/email/confirm/page'
import { createOptinToken, createUnsubscribeToken } from '@/lib/email/unsubscribe-token'
import { WEEKLY_EMAIL_CONSENT_VERSION } from '@/lib/email/consent'

const SECRET = 'q'.repeat(40)
const U = '11111111-1111-4111-8111-111111111111'

beforeEach(() => {
  process.env.EMAIL_TOKEN_SECRET = SECRET
  process.env.SALA_AVISOS = '1'
  h.locale = 'es'
})
afterEach(() => {
  delete process.env.EMAIL_TOKEN_SECRET
  delete process.env.SALA_AVISOS
})

async function confirmPage(query: Record<string, string>, locale = 'es') {
  h.locale = locale
  return render((await ConfirmPage({ params: Promise.resolve({ locale }), searchParams: Promise.resolve(query) })) as ReactElement)
}
async function unsubscribePage(query: Record<string, string>, locale = 'es') {
  h.locale = locale
  return render((await UnsubscribePage({ params: Promise.resolve({ locale }), searchParams: Promise.resolve(query) })) as ReactElement)
}

/** El estado que pinta la página: `data-sala-email`, el tono y el `h1`. */
function state(container: HTMLElement) {
  const main = container.querySelector('main[data-sala-email]')!
  return {
    view: main.getAttribute('data-sala-email'),
    tone: main.querySelector('[data-sala-block-state]')!.getAttribute('data-sala-block-state'),
    h1: screen.getByRole('heading', { level: 1 }).textContent,
  }
}

describe('/email/confirm en «Sala»', () => {
  it('confirmar: h1, texto y POST con SalaButton (abrir no activa nada)', async () => {
    const t = createOptinToken(U, 'a@x.es', WEEKLY_EMAIL_CONSENT_VERSION, SECRET)
    const { container } = await confirmPage({ t }, 'en')
    expect(state(container)).toEqual({ view: 'confirm', tone: 'neutral', h1: 'email.confirm.title' })
    expect(screen.getByText('email.confirm.body')).toBeInTheDocument()
    const form = container.querySelector('form')!
    expect(form).toHaveAttribute('method', 'post')
    expect(form).toHaveAttribute('action', '/api/email/confirm')
    expect((form.querySelector('input[name="t"]') as HTMLInputElement).value).toBe(t)
    expect((form.querySelector('input[name="l"]') as HTMLInputElement).value).toBe('en')
    const button = screen.getByRole('button', { name: 'email.confirm.confirm' })
    expect(button).toHaveAttribute('type', 'submit')
    expect(form).toContainElement(button)
    expect(screen.getByRole('link', { name: 'email.confirm.settings' })).toHaveAttribute('href', '/en/settings#email')
    // Sin la tarjeta de antes.
    expect(container.querySelector('.rounded-bento')).toBeNull()
  })

  it('hecho: Calendario y Ajustes, sin botón', async () => {
    const { container } = await confirmPage({ status: 'done' })
    expect(state(container)).toEqual({ view: 'done', tone: 'neutral', h1: 'email.confirm.doneTitle' })
    expect(screen.queryByRole('button')).toBeNull()
    expect(screen.getAllByRole('link').map((a) => a.getAttribute('href'))).toEqual(['/es/calendar', '/es/settings#email'])
  })

  it('inválido y caducado (texto viejo): con el dibujo de error y solo Ajustes', async () => {
    const invalid = await confirmPage({ t: createUnsubscribeToken(U, SECRET) })
    expect(state(invalid.container)).toEqual({ view: 'invalid', tone: 'error', h1: 'email.confirm.invalidTitle' })
    expect(screen.queryByRole('button')).toBeNull()
    invalid.unmount()
    const stale = await confirmPage({ t: createOptinToken(U, 'a@x.es', '2020-01-v0', SECRET) })
    expect(state(stale.container)).toEqual({ view: 'stale', tone: 'error', h1: 'email.confirm.staleTitle' })
    expect(stale.container.querySelector('[data-sala-block-state] [aria-hidden="true"] svg')).not.toBeNull()
    expect(screen.getAllByRole('link').map((a) => a.getAttribute('href'))).toEqual(['/es/settings#email'])
  })

  it('error con el enlace: «Reintentar» con el mismo POST', async () => {
    const { container } = await confirmPage({ status: 'error', t: 'v1.a.b' })
    expect(state(container)).toEqual({ view: 'error', tone: 'error', h1: 'email.confirm.errorTitle' })
    expect(screen.getByRole('button', { name: 'email.confirm.retry' })).toBeInTheDocument()
    expect((container.querySelector('input[name="t"]') as HTMLInputElement).value).toBe('v1.a.b')
  })

  it('error sin enlace: sin botón, solo Ajustes', async () => {
    const { container } = await confirmPage({ status: 'error' })
    expect(state(container)).toEqual({ view: 'error', tone: 'error', h1: 'email.confirm.errorTitle' })
    expect(screen.queryByRole('button')).toBeNull()
    expect(screen.getAllByRole('link').map((a) => a.getAttribute('href'))).toEqual(['/es/settings#email'])
  })

  it('con la bandera apagada, la página de hoy', async () => {
    delete process.env.SALA_AVISOS
    const { container } = await confirmPage({ status: 'done' })
    expect(container.querySelector('main[data-sala-email]')).toBeNull()
    expect(container.querySelector('.rounded-bento')).not.toBeNull()
  })
})

describe('/email/unsubscribe en «Sala»', () => {
  it('confirmar: POST con SalaButton y Ajustes', async () => {
    const t = createUnsubscribeToken(U, SECRET)
    const { container } = await unsubscribePage({ t })
    expect(state(container)).toEqual({ view: 'confirm', tone: 'neutral', h1: 'email.unsubscribe.title' })
    const form = container.querySelector('form')!
    expect(form).toHaveAttribute('action', '/api/email/unsubscribe')
    expect(form).toContainElement(screen.getByRole('button', { name: 'email.unsubscribe.confirm' }))
    expect(screen.getAllByRole('link').map((a) => a.getAttribute('href'))).toEqual(['/es/settings#email'])
  })

  it('hecho: Ajustes y volver al inicio', async () => {
    const { container } = await unsubscribePage({ status: 'done' }, 'en')
    expect(state(container)).toEqual({ view: 'done', tone: 'neutral', h1: 'email.unsubscribe.doneTitle' })
    expect(screen.getAllByRole('link').map((a) => a.getAttribute('href'))).toEqual(['/en/settings#email', '/en'])
  })

  it('inválido: el dibujo de error, Ajustes y el correo de contacto en la frase (A24)', async () => {
    const { container } = await unsubscribePage({ t: 'v1.Zm9v.YmFy' })
    expect(state(container)).toEqual({ view: 'invalid', tone: 'error', h1: 'email.unsubscribe.invalidTitle' })
    expect(screen.getByRole('link', { name: LEGAL_CONTACT_EMAIL })).toHaveAttribute('href', `mailto:${LEGAL_CONTACT_EMAIL}`)
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('error: «Reintentar» con el mismo enlace', async () => {
    const { container } = await unsubscribePage({ status: 'error', t: 'v1.a.b' })
    expect(state(container)).toEqual({ view: 'error', tone: 'error', h1: 'email.unsubscribe.errorTitle' })
    expect(screen.getByRole('button', { name: 'email.unsubscribe.retry' })).toBeInTheDocument()
  })

  it('error sin enlace: sin botón, Ajustes y volver al inicio', async () => {
    const { container } = await unsubscribePage({ status: 'error' })
    expect(state(container)).toEqual({ view: 'error', tone: 'error', h1: 'email.unsubscribe.errorTitle' })
    expect(screen.queryByRole('button')).toBeNull()
    expect(screen.getAllByRole('link').map((a) => a.getAttribute('href'))).toEqual(['/es/settings#email', '/es'])
  })

  it('con la bandera apagada, la página de hoy (y el correo de contacto de antes)', async () => {
    delete process.env.SALA_AVISOS
    const { container } = await unsubscribePage({ status: 'invalid' })
    expect(container.querySelector('main[data-sala-email]')).toBeNull()
    expect(container.querySelector('.rounded-bento')).not.toBeNull()
    expect(screen.getByRole('link', { name: LEGAL_CONTACT_EMAIL }).className).toMatch(/underline-offset-4/)
  })
})
