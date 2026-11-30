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
import type { BlockedProfile } from '@/lib/social/friends'

type Scenario = {
  user: { id: string } | null
  username: string | null
  friends: Friendship[]
  received: Friendship[] | Error
  sent: Friendship[]
  blocked: BlockedProfile[] | Error
}

const { state, stub } = vi.hoisted(() => ({
  stub: (name: string) => (props: Record<string, unknown>) => (
    <div data-stub={name} data-props={JSON.stringify(props)} />
  ),
  state: {
    s: null as unknown as Scenario,
    sala: null as Record<string, unknown> | null,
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
  getPendingFriendships: vi.fn(async () => {
    if (state.s.received instanceof Error) throw state.s.received
    return { received: state.s.received, sent: state.s.sent }
  }),
  getBlockedUsers: vi.fn(async () => {
    if (state.s.blocked instanceof Error) throw state.s.blocked
    return state.s.blocked
  }),
}))
vi.mock('@/lib/analytics/invite', () => ({
  inviteUrl: (locale: string, u: { username: string }) => `https://kultura.test/${locale}/u/${u.username}?inv=firma`,
}))
vi.mock('@/lib/site-url', () => ({ siteUrl: () => 'https://kultura.test' }))
vi.mock('@/lib/logger', () => ({ createLogger: () => ({ error: vi.fn(), warn: vi.fn(), info: vi.fn() }) }))
vi.mock('@/app/[locale]/(app)/friends/FriendsClient', () => ({ FriendsClient: stub('FriendsClient') }))
// Con «Sala» las piezas llegan por next/dynamic: aquí, dobles que guardan lo que reciben.
vi.mock('@/components/friends/sala/SalaFriendsLazy', () => ({
  SalaFriendsLazy: (props: Record<string, unknown>) => {
    state.sala = props
    return <div data-sala-stub="friends" />
  },
}))
vi.mock('@/components/friends/sala/SalaFriendsSkeletonLazy', () => ({
  SalaFriendsSkeletonLazy: (props: Record<string, unknown>) => (
    <div data-sala-stub="skeleton" data-props={JSON.stringify(props)} />
  ),
}))

import FriendsPage from '@/app/[locale]/(app)/friends/page'
import FriendsLoading from '@/app/[locale]/(app)/friends/loading'

function person(id: string, username: string) {
  return { id, username, avatarColor: 'red', avatarInitials: username.slice(0, 2).toUpperCase() }
}

const FRIENDS: Friendship[] = [
  { id: 'f1', requesterId: 'u1', receiverId: 'u2', status: 'accepted', createdAt: '2026-01-01T00:00:00Z', otherUser: person('u2', 'lucia') },
  { id: 'f2', requesterId: 'u3', receiverId: 'u1', status: 'accepted', createdAt: '2026-01-02T00:00:00Z', otherUser: person('u3', 'bruno') },
] as Friendship[]

const SENT: Friendship[] = [
  { id: 's1', requesterId: 'u1', receiverId: 'u5', status: 'pending', createdAt: '2026-01-04T00:00:00Z', otherUser: person('u5', 'nora') },
] as Friendship[]

const RECEIVED: Friendship[] = [
  { id: 'r1', requesterId: 'u4', receiverId: 'u1', status: 'pending', createdAt: '2026-01-03T00:00:00Z', otherUser: person('u4', 'pau') },
] as Friendship[]

const BLOCKED: BlockedProfile[] = [{ id: 'b1', username: 'bruno', avatarColor: '#123456', avatarInitials: 'BR' }]

function scenario(over: Partial<Scenario> = {}): Scenario {
  return { user: { id: 'u1' }, username: 'ana', friends: FRIENDS, received: RECEIVED, sent: SENT, blocked: BLOCKED, ...over }
}

async function renderPage(locale = 'es'): Promise<string> {
  const el = (await FriendsPage({ params: Promise.resolve({ locale }) })) as ReactElement
  return renderToStaticMarkup(el)
}

beforeEach(() => {
  state.s = scenario()
  state.sala = null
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

describe('/friends con «Sala» (SALA_AMIGOS=1)', () => {
  beforeEach(() => {
    process.env.SALA_AMIGOS = '1'
  })

  it('Amigos de «Sala» sustituye a la de hoy, con las solicitudes en los dos sentidos', async () => {
    const html = await renderPage()
    expect(html).toBe('<div data-sala-stub="friends"></div>')
    expect(state.sala).toEqual({
      friends: FRIENDS,
      received: RECEIVED,
      sent: SENT,
      pendingError: false,
      blocked: BLOCKED,
      blockedError: false,
      inviteUrl: 'https://kultura.test/es/u/ana?inv=firma',
    })
  })

  it('AM4 (B17): si fallan los bloqueados, sale igual con blockedError', async () => {
    state.s = scenario({ blocked: new Error('boom') })
    await renderPage()
    expect(state.sala).toMatchObject({ friends: FRIENDS, pendingError: false, blocked: [], blockedError: true })
  })

  it('si fallan las solicitudes, sale con los amigos y pendingError', async () => {
    state.s = scenario({ received: new Error('boom') })
    await renderPage()
    expect(state.sala).toEqual({
      friends: FRIENDS,
      received: [],
      sent: [],
      pendingError: true,
      blocked: BLOCKED,
      blockedError: false,
      inviteUrl: 'https://kultura.test/es/u/ana?inv=firma',
    })
  })

  it('AM2: sin nombre de usuario no hay enlace de invitación', async () => {
    state.s = scenario({ username: null })
    await renderPage()
    expect(state.sala?.inviteUrl).toBeNull()
  })

  it('loading.tsx pinta el esqueleto de «Sala» con el aviso de carga', async () => {
    const html = renderToStaticMarkup((await FriendsLoading()) as ReactElement)
    expect(html).toBe('<div data-sala-stub="skeleton" data-props="{&quot;loadingLabel&quot;:&quot;common.loading&quot;}"></div>')
  })

  it('sin sesión, a /login también', async () => {
    state.s = scenario({ user: null })
    await expect(renderPage()).rejects.toThrow('NEXT_REDIRECT')
  })
})
