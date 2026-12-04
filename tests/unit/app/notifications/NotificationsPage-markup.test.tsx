// ============================================================
// KULTURA — /notifications («Avisos»): HTML de la página (caracterización,
// fase 8.5 Av1).
//
// Fija lo que pinta hoy Avisos en el servidor (con avisos, vacío, error y el
// esqueleto de `loading.tsx`) para que la bandera `SALA_AVISOS` apagada lo
// deje EXACTAMENTE igual. La instantánea se sacó antes de tocar la página:
// si cambia, algo de «Sala» se ha colado.
// ============================================================

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import type { ReactElement } from 'react'
import type { AppNotification } from '@/lib/social/notifications'

const h = vi.hoisted(() => ({
  user: { id: 'u1' } as { id: string } | null,
  notifications: [] as unknown[],
  fail: false,
}))

const fmt = (ns: string | undefined, key: string, values?: Record<string, unknown>) =>
  `${ns ? `${ns}.` : ''}${key}${values ? `(${Object.values(values).join(',')})` : ''}`

vi.mock('next/navigation', () => ({ redirect: vi.fn((to: string) => { throw new Error(`NEXT_REDIRECT ${to}`) }) }))
vi.mock('next-intl/server', () => ({
  getLocale: vi.fn(async () => 'es'),
  getTranslations: vi.fn(async (ns: string) => (k: string, v?: Record<string, unknown>) => fmt(ns, k, v)),
}))
vi.mock('next-intl', () => ({
  useTranslations: (ns?: string) => (k: string, v?: Record<string, unknown>) => fmt(ns, k, v),
  useLocale: () => 'es',
}))
vi.mock('@/i18n/navigation', () => ({
  Link: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn(), replace: vi.fn() }),
}))
vi.mock('@/lib/supabase/server', () => ({
  createClient: vi.fn(async () => ({
    auth: { getUser: async () => ({ data: { user: h.user }, error: null }) },
  })),
}))
vi.mock('@/lib/social/notifications', () => ({
  getNotifications: vi.fn(async () => {
    if (h.fail) throw new Error('boom')
    return h.notifications
  }),
  getGroupInviteState: vi.fn(async () => ({ pendingIds: ['inv1'], readableGroupIds: ['g1'] })),
  markAllRead: vi.fn(async () => {}),
}))
vi.mock('@/lib/logger', () => ({ createLogger: () => ({ error: vi.fn(), warn: vi.fn(), info: vi.fn() }) }))

import NotificationsPage from '@/app/[locale]/(app)/notifications/page'
import NotificationsLoading from '@/app/[locale]/(app)/notifications/loading'

const NOW = new Date('2026-12-14T12:00:00Z')
const AVISOS: AppNotification[] = [
  {
    id: 'n1',
    type: 'recommendation',
    payload: { fromUsername: 'lucia_lee', mediaId: 'movie_603', mediaTitle: 'Matrix', message: 'Tienes que verla ya' },
    readAt: null,
    createdAt: '2026-12-14T11:30:00Z',
  },
  {
    id: 'n2',
    type: 'group_invite',
    payload: { fromUsername: 'marta', groupId: 'g1', groupName: 'Club de cine', invitationId: 'inv1' },
    readAt: null,
    createdAt: '2026-12-14T09:00:00Z',
  },
  {
    id: 'n3',
    type: 'list_invite',
    payload: { fromUsername: 'pablo', listId: 'l1', listName: 'Para el verano' },
    readAt: '2026-12-13T20:00:00Z',
    createdAt: '2026-12-13T18:00:00Z',
  },
  {
    id: 'n4',
    type: 'invite_accepted',
    payload: { fromUsername: 'nuevo_amigo' },
    readAt: '2026-12-10T10:00:00Z',
    createdAt: '2026-12-01T10:00:00Z',
  },
]

async function renderPage(): Promise<string> {
  return renderToStaticMarkup((await NotificationsPage()) as ReactElement)
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(NOW)
  h.user = { id: 'u1' }
  h.notifications = AVISOS
  h.fail = false
  delete process.env.SALA_AVISOS
})
afterEach(() => {
  vi.useRealTimers()
  delete process.env.SALA_AVISOS
})

describe('/notifications sin «Sala» (SALA_AVISOS apagada): marcado de hoy', () => {
  it('con avisos de los cuatro tipos, leídos y sin leer', async () => {
    expect(await renderPage()).toMatchSnapshot()
  })

  it('sin avisos', async () => {
    h.notifications = []
    expect(await renderPage()).toMatchSnapshot()
  })

  it('si falla la carga', async () => {
    h.fail = true
    expect(await renderPage()).toMatchSnapshot()
  })

  it('esqueleto (loading.tsx)', async () => {
    expect(renderToStaticMarkup((await NotificationsLoading()) as ReactElement)).toMatchSnapshot()
  })
})
