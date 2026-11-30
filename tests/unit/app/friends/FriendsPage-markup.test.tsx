// ============================================================
// KULTURA — /friends: HTML de la página (caracterización, fase 8.5 AM1).
//
// Fija lo que pinta hoy `/friends` en el servidor (el `main`, lo que recibe
// `FriendsClient` en cada caso y el esqueleto de `loading.tsx`) para que la
// bandera `SALA_AMIGOS` apagada lo deje EXACTAMENTE igual. La instantánea se
// sacó antes de tocar la página: si cambia, algo de «Sala» se ha colado. La
// pieza de cliente es un doble que escribe sus props (su comportamiento lo
// fija `tests/unit/app/friends/FriendsClient.test.tsx`).
// ============================================================

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import type { ReactElement } from 'react'
import type { Friendship } from '@/types/user'

type Scenario = {
  user: { id: string } | null
  username: string | null
  friends: Friendship[]
  received: Friendship[] | Error
}

const { state, stub } = vi.hoisted(() => ({
  stub: (name: string) => (props: Record<string, unknown>) => (
    <div data-stub={name} data-props={JSON.stringify(props)} />
  ),
  state: {
    s: null as unknown as Scenario,
  },
}))

vi.mock('next/navigation', () => ({ redirect: vi.fn((to: string) => { throw new Error(`NEXT_REDIRECT ${to}`) }) }))
vi.mock('next-intl/server', () => ({
  getTranslations: vi.fn(async (ns?: string | { namespace: string }) => {
    const name = typeof ns === 'string' ? ns : ns?.namespace
    return (k: string) => `${name}.${k}`
  }),
}))
vi.mock('@/lib/supabase/server', () => ({
  createClient: vi.fn(async () => ({
    auth: { getUser: async () => ({ data: { user: state.s.user }, error: null }) },
    from: () => ({
      select: () => ({
        eq: () => ({
          maybeSingle: async () => ({ data: state.s.username ? { username: state.s.username } : null, error: null }),
        }),
      }),
    }),
  })),
}))
vi.mock('@/lib/social/friends', () => ({
  getFriends: vi.fn(async () => state.s.friends),
  getPendingRequests: vi.fn(async () => {
    if (state.s.received instanceof Error) throw state.s.received
    return state.s.received
  }),
}))
vi.mock('@/lib/analytics/invite', () => ({
  inviteUrl: (locale: string, u: { username: string }) => `https://kultura.test/${locale}/u/${u.username}?inv=firma`,
}))
vi.mock('@/lib/site-url', () => ({ siteUrl: () => 'https://kultura.test' }))
vi.mock('@/lib/logger', () => ({ createLogger: () => ({ error: vi.fn(), warn: vi.fn(), info: vi.fn() }) }))
vi.mock('@/app/[locale]/(app)/friends/FriendsClient', () => ({ FriendsClient: stub('FriendsClient') }))

import FriendsPage from '@/app/[locale]/(app)/friends/page'
import FriendsLoading from '@/app/[locale]/(app)/friends/loading'

function person(id: string, username: string) {
  return { id, username, avatarColor: 'red', avatarInitials: username.slice(0, 2).toUpperCase() }
}

const FRIENDS: Friendship[] = [
  { id: 'f1', requesterId: 'u1', receiverId: 'u2', status: 'accepted', createdAt: '2026-01-01T00:00:00Z', otherUser: person('u2', 'lucia') },
  { id: 'f2', requesterId: 'u3', receiverId: 'u1', status: 'accepted', createdAt: '2026-01-02T00:00:00Z', otherUser: person('u3', 'bruno') },
] as Friendship[]

const RECEIVED: Friendship[] = [
  { id: 'r1', requesterId: 'u4', receiverId: 'u1', status: 'pending', createdAt: '2026-01-03T00:00:00Z', otherUser: person('u4', 'pau') },
] as Friendship[]

function scenario(over: Partial<Scenario> = {}): Scenario {
  return { user: { id: 'u1' }, username: 'ana', friends: FRIENDS, received: RECEIVED, ...over }
}

async function renderPage(locale = 'es'): Promise<string> {
  const el = (await FriendsPage({ params: Promise.resolve({ locale }) })) as ReactElement
  return renderToStaticMarkup(el)
}

beforeEach(() => {
  state.s = scenario()
  delete process.env.SALA_AMIGOS
})
afterEach(() => {
  delete process.env.SALA_AMIGOS
})

describe('/friends sin «Sala» (SALA_AMIGOS apagada): marcado de hoy', () => {
  it('con amigos y una solicitud recibida', async () => {
    expect(await renderPage()).toMatchSnapshot()
  })

  it('vacío, sin nombre de usuario y en inglés', async () => {
    state.s = scenario({ username: null, friends: [], received: [] })
    expect(await renderPage('en')).toMatchSnapshot()
  })

  it('si fallan las solicitudes, sale con los amigos y el aviso', async () => {
    state.s = scenario({ received: new Error('boom') })
    expect(await renderPage()).toMatchSnapshot()
  })

  it('con SALA_AMIGOS=0 tampoco hay «Sala»', async () => {
    const before = await renderPage()
    process.env.SALA_AMIGOS = '0'
    const html = await renderPage()
    expect(html).not.toContain('data-sala')
    expect(html).toBe(before)
  })

  it('esqueleto de loading.tsx', async () => {
    const html = renderToStaticMarkup((await FriendsLoading()) as ReactElement)
    expect(html).toMatchSnapshot()
    expect(html).not.toContain('data-sala')
  })

  it('sin sesión, a /login con vuelta a Amigos', async () => {
    state.s = scenario({ user: null })
    await expect(renderPage()).rejects.toThrow('NEXT_REDIRECT /es/login?next=%2Fes%2Ffriends')
  })
})
