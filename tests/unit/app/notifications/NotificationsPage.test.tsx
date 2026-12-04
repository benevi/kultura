// ============================================================
// KULTURA — /notifications («Avisos»): la página por estados (fase 8.5 Av0d).
//
// Con la lista, con el error de carga (A12: un `h2` y «Reintentar», que
// recarga la página entera) y sin sesión (A28: a entrar con idioma y `next`).
// La lista es un doble: su comportamiento lo fija NotificationsList.test.tsx.
// ============================================================

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import type { ReactElement } from 'react'

const { state, markAllRead } = vi.hoisted(() => ({
  state: {
    user: { id: 'u1' } as { id: string } | null,
    fail: false,
  },
  markAllRead: vi.fn(async (_id: string) => {}),
}))

vi.mock('next/navigation', () => ({ redirect: vi.fn((to: string) => { throw new Error(`NEXT_REDIRECT ${to}`) }) }))
vi.mock('next-intl/server', () => ({
  getLocale: vi.fn(async () => 'es'),
  getTranslations: vi.fn(async (ns: string) => (k: string) => `${ns}.${k}`),
}))
vi.mock('@/lib/supabase/server', () => ({
  createClient: vi.fn(async () => ({
    auth: { getUser: async () => ({ data: { user: state.user }, error: null }) },
  })),
}))
vi.mock('@/lib/social/notifications', () => ({
  getNotifications: vi.fn(async () => {
    if (state.fail) throw new Error('boom')
    return []
  }),
  getGroupInviteState: vi.fn(async () => ({ pendingIds: [], readableGroupIds: [] })),
  markAllRead,
}))
vi.mock('@/lib/logger', () => ({ createLogger: () => ({ error: vi.fn(), warn: vi.fn(), info: vi.fn() }) }))
vi.mock('@/app/[locale]/(app)/notifications/NotificationsList', () => ({
  NotificationsList: () => <ul data-stub="NotificationsList" />,
}))
vi.mock('@/components/notifications/sala/SalaNotificationsList', () => ({
  SalaNotificationsList: ({ now }: { now: string }) => <div data-stub="SalaNotificationsList" data-now={now} />,
}))
vi.mock('@/components/layout/sala/SalaChromeAssets', () => ({ SalaChromeAssets: () => null }))

import NotificationsPage from '@/app/[locale]/(app)/notifications/page'

async function render(): Promise<string> {
  return renderToStaticMarkup((await NotificationsPage()) as ReactElement)
}

describe('/notifications', () => {
  beforeEach(() => {
    state.user = { id: 'u1' }
    state.fail = false
    markAllRead.mockClear()
  })

  it('con avisos: el título y la lista; marca todo leído', async () => {
    const html = await render()
    expect(html).toContain('notifications.title')
    expect(html).toContain('data-stub="NotificationsList"')
    expect(html).not.toContain('<h2')
    expect(markAllRead).toHaveBeenCalledWith('u1')
  })

  it('si falla la carga: un h2 con el error y «Reintentar» que recarga /es/notifications (A12)', async () => {
    state.fail = true
    const html = await render()
    expect(html).not.toContain('data-stub="NotificationsList"')
    expect(html).toMatch(/<h2[^>]*>notifications\.loadError<\/h2>/)
    expect(html).toMatch(/<a [^>]*href="\/es\/notifications"[^>]*>notifications\.retry<\/a>/)
    // Sin cargar no se marca nada como leído.
    expect(markAllRead).not.toHaveBeenCalled()
  })

  it('sin sesión: a entrar con idioma y vuelta a Avisos (A28)', async () => {
    state.user = null
    await expect(render()).rejects.toThrow('NEXT_REDIRECT /es/login?next=%2Fes%2Fnotifications')
  })
})

describe('/notifications en «Sala» (SALA_AVISOS=1, Av1)', () => {
  beforeEach(() => {
    state.user = { id: 'u1' }
    state.fail = false
    markAllRead.mockClear()
    process.env.SALA_AVISOS = '1'
  })
  afterEach(() => {
    delete process.env.SALA_AVISOS
  })

  it('h1 de «Sala» y la lista en modo «Sala»', async () => {
    const html = await render()
    expect(html).toMatch(/<main id="main" data-sala-notifications=""/)
    expect(html).toMatch(/<h1 class="sala-type-heading[^"]*">notifications\.title<\/h1>/)
    expect(html).toContain('data-stub="SalaNotificationsList"')
    // «Ahora» del servidor, para agrupar igual al hidratar.
    expect(html).toMatch(/data-now="\d{4}-\d{2}-\d{2}T[^"]+Z"/)
    expect(html).not.toContain('data-stub="NotificationsList"')
  })

  it('si falla la carga: SalaBlockState de error con h2 y «Reintentar» que recarga la página', async () => {
    state.fail = true
    const html = await render()
    expect(html).toContain('data-sala-block-state="error"')
    expect(html).toMatch(/<h2[^>]*>notifications\.loadError<\/h2>/)
    expect(html).toMatch(/<a href="\/es\/notifications" class="[^"]*">notifications\.retry<\/a>/)
    expect(markAllRead).not.toHaveBeenCalled()
  })
})
