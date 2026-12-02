// ============================================================
// KULTURA — /chat/[id]: HTML de la página (caracterización, fase 8.5 C3).
//
// Fija lo que pinta hoy `/chat/[id]` en el servidor (el `main`, lo que recibe
// `ConversationClient`, el título de la pestaña y el esqueleto de
// `loading.tsx`) para que la bandera `SALA_CHAT` apagada lo deje EXACTAMENTE
// igual. La instantánea se sacó antes de tocar la página: si cambia, algo de
// «Sala» se ha colado. La pieza de cliente es un doble que escribe sus props.
// ============================================================

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import type { ReactElement } from 'react'

type Other = { id: string; username: string; avatar_color: string; avatar_initials: string }
type Scenario = {
  user: { id: string } | null
  member: boolean
  /** El otro miembro; `null` si salió. */
  other: Other | null
  canSend: boolean | 'error'
  /** Yo le he bloqueado. */
  blockedByMe: boolean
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

/** Un `from(tabla)` encadenable: contesta según la tabla y los filtros. */
function query(table: string) {
  const filters: Array<[string, string, unknown]> = []
  const answer = async () => {
    if (table === 'conversation_members') {
      const other = filters.some(([op]) => op === 'neq')
      if (other) return { data: state.s.other ? { user_id: state.s.other.id, users: state.s.other } : null, error: null }
      return { data: state.s.member ? { user_id: 'u1' } : null, error: null }
    }
    if (table === 'blocks') return { data: state.s.blockedByMe ? { blocked_id: state.s.other?.id } : null, error: null }
    return { data: null, error: null }
  }
  const builder = {
    select: () => builder,
    eq: (col: string, v: unknown) => (filters.push(['eq', col, v]), builder),
    neq: (col: string, v: unknown) => (filters.push(['neq', col, v]), builder),
    limit: () => builder,
    maybeSingle: answer,
    then: (ok: (v: unknown) => unknown, ko?: (e: unknown) => unknown) => answer().then(ok, ko),
  }
  return builder
}

vi.mock('next/navigation', () => ({
  redirect: vi.fn((to: string) => {
    throw new Error(`NEXT_REDIRECT ${to}`)
  }),
  notFound: vi.fn(() => {
    throw new Error('NEXT_NOT_FOUND')
  }),
}))
vi.mock('next-intl/server', () => ({
  getTranslations: vi.fn(async (ns?: string | { namespace: string; locale?: string }) => {
    const name = typeof ns === 'string' ? ns : ns?.namespace
    return (k: string, v?: Record<string, unknown>) => `${name}.${k}${v ? `(${Object.values(v).join('|')})` : ''}`
  }),
}))
vi.mock('@/lib/supabase/server', () => ({
  createClient: vi.fn(async () => ({
    auth: { getUser: async () => ({ data: { user: state.s.user }, error: null }) },
    from: (table: string) => query(table),
    rpc: async () =>
      state.s.canSend === 'error'
        ? { data: null, error: { message: 'boom' } }
        : { data: state.s.canSend, error: null },
  })),
}))
vi.mock('@/lib/logger', () => ({ createLogger: () => ({ error: vi.fn(), warn: vi.fn(), info: vi.fn() }) }))
vi.mock('@/app/[locale]/(app)/chat/[id]/ConversationClient', () => ({ ConversationClient: stub('ConversationClient') }))
// Con «Sala» las piezas llegan por next/dynamic: aquí, dobles que guardan lo que reciben.
vi.mock('@/components/chat/sala/SalaConversationLazy', () => ({
  SalaConversationLazy: (props: Record<string, unknown>) => {
    state.sala = props
    return <div data-sala-stub="conversation" />
  },
}))
vi.mock('@/components/chat/sala/SalaConversationSkeletonLazy', () => ({
  SalaConversationSkeletonLazy: (props: Record<string, unknown>) => (
    <div data-sala-stub="skeleton" data-props={JSON.stringify(props)} />
  ),
}))

import ConversationPage, { generateMetadata } from '@/app/[locale]/(app)/chat/[id]/page'
import ConversationLoading from '@/app/[locale]/(app)/chat/[id]/loading'

const LUCIA: Other = { id: 'u2', username: 'lucia_lee', avatar_color: '#123456', avatar_initials: 'LL' }
const params = (locale = 'es') => Promise.resolve({ locale, id: 'c1' })

async function renderPage(locale = 'es'): Promise<string> {
  const el = (await ConversationPage({ params: params(locale) })) as ReactElement
  return renderToStaticMarkup(el)
}

beforeEach(() => {
  state.s = { user: { id: 'u1' }, member: true, other: LUCIA, canSend: true, blockedByMe: false }
  state.sala = null
  delete process.env.SALA_CHAT
})
afterEach(() => {
  delete process.env.SALA_CHAT
})

describe('/chat/[id] sin «Sala» (SALA_CHAT apagada): marcado de hoy', () => {
  it('con el otro y pudiendo escribir', async () => {
    expect(await renderPage()).toMatchSnapshot()
  })

  it('el otro salió y no se puede escribir', async () => {
    state.s = { ...state.s, other: null, canSend: false }
    expect(await renderPage()).toMatchSnapshot()
  })

  it('si `can_send_message` falla, se deja escribir', async () => {
    state.s = { ...state.s, canSend: 'error' }
    expect(await renderPage()).toContain('&quot;canSend&quot;:true')
  })

  it('con SALA_CHAT=0 tampoco hay «Sala»', async () => {
    const before = await renderPage()
    process.env.SALA_CHAT = '0'
    expect(await renderPage()).toBe(before)
    expect(before).not.toContain('data-sala')
  })

  it('la pestaña dice «Mensajes»', async () => {
    expect(await generateMetadata({ params: params() })).toEqual({ title: 'chat.title' })
  })

  it('esqueleto de loading.tsx', async () => {
    const html = renderToStaticMarkup((await ConversationLoading()) as ReactElement)
    expect(html).toMatchSnapshot()
    expect(html).not.toContain('data-sala')
  })

  it('sin sesión, a /login', async () => {
    state.s = { ...state.s, user: null }
    await expect(renderPage()).rejects.toThrow('NEXT_REDIRECT /login')
  })

  it('si no eres miembro, 404', async () => {
    state.s = { ...state.s, member: false }
    await expect(renderPage()).rejects.toThrow('NEXT_NOT_FOUND')
  })
})

describe('/chat/[id] con «Sala» (SALA_CHAT=1)', () => {
  beforeEach(() => {
    process.env.SALA_CHAT = '1'
  })

  it('la conversación de «Sala» con lo leído en el servidor', async () => {
    expect(await renderPage()).toBe('<div data-sala-stub="conversation"></div>')
    expect(state.sala).toEqual({ conversationId: 'c1', otherUser: LUCIA, currentUserId: 'u1', canSend: true, blocked: false })
  })

  it('si yo le he bloqueado, lo sabe desde el servidor (C19, [Q3])', async () => {
    state.s = { ...state.s, blockedByMe: true, canSend: false }
    await renderPage()
    expect(state.sala).toMatchObject({ canSend: false, blocked: true })
  })

  it('el otro salió: sin otro y sin bloqueo', async () => {
    state.s = { ...state.s, other: null, canSend: false, blockedByMe: true }
    await renderPage()
    expect(state.sala).toMatchObject({ otherUser: null, canSend: false, blocked: false })
  })

  it('si `can_send_message` falla, se deja escribir', async () => {
    state.s = { ...state.s, canSend: 'error' }
    await renderPage()
    expect(state.sala).toMatchObject({ canSend: true })
  })

  it('la pestaña dice con quién hablas (C7)', async () => {
    expect(await generateMetadata({ params: params() })).toEqual({ title: 'chat.sala.tabTitle(lucia_lee)' })
  })

  it('la pestaña, «Mensajes» si el otro salió o no eres miembro', async () => {
    state.s = { ...state.s, other: null }
    expect(await generateMetadata({ params: params() })).toEqual({ title: 'chat.title' })
    state.s = { ...state.s, other: LUCIA, member: false }
    expect(await generateMetadata({ params: params() })).toEqual({ title: 'chat.title' })
  })

  it('loading.tsx pinta el esqueleto de «Sala» con el aviso de carga', async () => {
    const html = renderToStaticMarkup((await ConversationLoading()) as ReactElement)
    expect(html).toBe(
      '<div data-sala-stub="skeleton" data-props="{&quot;loadingLabel&quot;:&quot;chat.openingConversation&quot;}"></div>'
    )
  })

  it('sin sesión, a /login con vuelta a la conversación', async () => {
    state.s = { ...state.s, user: null }
    await expect(renderPage('en')).rejects.toThrow('NEXT_REDIRECT /en/login?next=%2Fen%2Fchat%2Fc1')
  })

  it('si no eres miembro, 404', async () => {
    state.s = { ...state.s, member: false }
    await expect(renderPage()).rejects.toThrow('NEXT_NOT_FOUND')
  })
})
