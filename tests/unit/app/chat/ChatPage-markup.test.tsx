// ============================================================
// KULTURA — /chat: HTML de la página (caracterización, fase 8.5 C1).
//
// Fija lo que pinta hoy `/chat` en el servidor (el `main`, lo que recibe
// `ChatClient` y el esqueleto de `loading.tsx`) para que la bandera
// `SALA_CHAT` apagada lo deje EXACTAMENTE igual. La instantánea se sacó
// antes de tocar la página: si cambia, algo de «Sala» se ha colado. La pieza
// de cliente es un doble que escribe sus props.
// ============================================================

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import type { ReactElement } from 'react'
import type { Friendship } from '@/types/user'
import type { ConversationSummary } from '@/lib/chat/service'

type Scenario = {
  user: { id: string } | null
  friends: Friendship[] | Error
  conversations: ConversationSummary[] | 'error'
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
  })),
}))
vi.mock('@/lib/social/friends', () => ({
  getFriends: vi.fn(async () => {
    if (state.s.friends instanceof Error) throw state.s.friends
    return state.s.friends
  }),
}))
vi.mock('@/lib/chat/service', () => ({
  listConversations: vi.fn(async () =>
    state.s.conversations === 'error'
      ? { ok: false, code: 'internal', message: 'Failed to load conversations' }
      : { ok: true, value: state.s.conversations }
  ),
}))
vi.mock('@/lib/logger', () => ({ createLogger: () => ({ error: vi.fn(), warn: vi.fn(), info: vi.fn() }) }))
vi.mock('@/app/[locale]/(app)/chat/ChatClient', () => ({ ChatClient: stub('ChatClient') }))
// Con «Sala» las piezas llegan por next/dynamic: aquí, dobles que guardan lo que reciben.
vi.mock('@/components/chat/sala/SalaChatLazy', () => ({
  SalaChatLazy: (props: Record<string, unknown>) => {
    state.sala = props
    return <div data-sala-stub="chat" />
  },
}))
vi.mock('@/components/chat/sala/SalaChatSkeletonLazy', () => ({
  SalaChatSkeletonLazy: (props: Record<string, unknown>) => (
    <div data-sala-stub="skeleton" data-props={JSON.stringify(props)} />
  ),
}))

import ChatPage from '@/app/[locale]/(app)/chat/(indice)/page'
import ChatLoading from '@/app/[locale]/(app)/chat/(indice)/loading'

const LUCIA = { id: 'u2', username: 'lucia_lee', avatarColor: '#123456', avatarInitials: 'LL' }
const FRIENDS = [
  {
    id: 'f1',
    requesterId: 'u1',
    receiverId: 'u2',
    status: 'accepted',
    createdAt: '2026-01-01T00:00:00Z',
    otherUser: LUCIA,
  },
  // Sin el otro (cuenta borrada): no entra en el selector.
  { id: 'f2', requesterId: 'u3', receiverId: 'u1', status: 'accepted', createdAt: '2026-01-02T00:00:00Z', otherUser: null },
] as unknown as Friendship[]

const CONVERSATIONS: ConversationSummary[] = [
  {
    id: 'c1',
    lastMessageAt: '2026-11-30T20:03:00Z',
    otherUser: { id: 'u2', username: 'lucia_lee', avatar_color: '#123456', avatar_initials: 'LL' },
    lastMessage: { content: '¿Has visto Origen?', isMine: false },
    unread: true,
  },
]

async function renderPage(locale = 'es'): Promise<string> {
  const el = (await ChatPage({ params: Promise.resolve({ locale }) })) as ReactElement
  return renderToStaticMarkup(el)
}

beforeEach(() => {
  state.s = { user: { id: 'u1' }, friends: FRIENDS, conversations: CONVERSATIONS }
  state.sala = null
  delete process.env.SALA_CHAT
})
afterEach(() => {
  delete process.env.SALA_CHAT
})

describe('/chat sin «Sala» (SALA_CHAT apagada): marcado de hoy', () => {
  it('con amigos', async () => {
    expect(await renderPage()).toMatchSnapshot()
  })

  it('sin amigos y en inglés', async () => {
    state.s = { ...state.s, friends: [] }
    expect(await renderPage('en')).toMatchSnapshot()
  })

  it('con SALA_CHAT=0 tampoco hay «Sala»', async () => {
    const before = await renderPage()
    process.env.SALA_CHAT = '0'
    expect(await renderPage()).toBe(before)
    expect(before).not.toContain('data-sala')
  })

  it('esqueleto de loading.tsx', async () => {
    const html = renderToStaticMarkup((await ChatLoading()) as ReactElement)
    expect(html).toMatchSnapshot()
    expect(html).not.toContain('data-sala')
  })

  it('sin sesión, a /login', async () => {
    state.s = { ...state.s, user: null }
    await expect(renderPage()).rejects.toThrow('NEXT_REDIRECT /login')
  })

  it('si fallan los amigos, lanza (error.tsx)', async () => {
    state.s = { ...state.s, friends: new Error('boom') }
    await expect(renderPage()).rejects.toThrow('boom')
  })
})

describe('/chat con «Sala» (SALA_CHAT=1)', () => {
  beforeEach(() => {
    process.env.SALA_CHAT = '1'
  })

  const LUCIA_FRIEND = { id: 'u2', username: 'lucia_lee', avatarColor: '#123456', avatarInitials: 'LL' }

  it('las conversaciones y los amigos, leídos en el servidor', async () => {
    expect(await renderPage()).toBe('<div data-sala-stub="chat"></div>')
    expect(state.sala).toEqual({ conversations: CONVERSATIONS, friends: [LUCIA_FRIEND] })
  })

  it('si fallan las conversaciones, sale igual con conversations: null', async () => {
    state.s = { ...state.s, conversations: 'error' }
    await renderPage()
    expect(state.sala).toEqual({ conversations: null, friends: [LUCIA_FRIEND] })
  })

  it('si fallan los amigos, la lista sale igual con friends: null (C21)', async () => {
    state.s = { ...state.s, friends: new Error('boom') }
    await renderPage()
    expect(state.sala).toEqual({ conversations: CONVERSATIONS, friends: null })
  })

  it('loading.tsx pinta el esqueleto de «Sala» con el aviso de carga', async () => {
    const html = renderToStaticMarkup((await ChatLoading()) as ReactElement)
    expect(html).toBe('<div data-sala-stub="skeleton" data-props="{&quot;loadingLabel&quot;:&quot;pwa.loading.chat&quot;}"></div>')
  })

  it('sin sesión, a /login con vuelta a Mensajes', async () => {
    state.s = { ...state.s, user: null }
    await expect(renderPage('en')).rejects.toThrow('NEXT_REDIRECT /en/login?next=%2Fen%2Fchat')
  })
})
