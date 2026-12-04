// ============================================================
// KULTURA — /notifications («Avisos»): la página por estados (fase 8.5 Av0d).
//
// Con la lista, con el error de carga (A12: un `h2` y «Reintentar», que
// recarga la página entera) y sin sesión (A28: a entrar con idioma y `next`).
// La lista es un doble: su comportamiento lo fija NotificationsList.test.tsx.
// ============================================================

import { describe, it, expect, vi, beforeEach } from 'vitest'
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
