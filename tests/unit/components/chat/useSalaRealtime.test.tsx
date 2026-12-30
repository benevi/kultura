// ============================================================
// KULTURA — `useSalaRealtime` (fase 8.5 C6): se une con el token (C12),
// `INSERT` con el autor sin consulta (C24), `DELETE` (C11), recuperar lo
// perdido al unirse, al reconectar y al volver a la pestaña, y «conexión
// perdida» solo si estuvo viva.
// ============================================================

import { useState } from 'react'
import { act, renderHook, waitFor } from '@testing-library/react'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import type { Message } from '@/app/[locale]/(app)/chat/[id]/_components/conversation'

type Handler = (payload: { new?: unknown; old?: unknown }) => void
const rt = vi.hoisted(() => ({
  order: [] as string[],
  handlers: {} as Record<string, Handler>,
  filters: {} as Record<string, unknown>,
  status: null as null | ((s: string) => void),
  removed: 0,
  from: vi.fn(),
}))
const client = vi.hoisted(() => ({ fetchNewerMessages: vi.fn() }))

vi.mock('@/lib/supabase/client', () => ({
  createClient: () => ({
    auth: {
      onAuthStateChange: (cb: (event: string, session: unknown) => void) => {
        cb('INITIAL_SESSION', { access_token: 't' })
        return { data: { subscription: { unsubscribe: () => {} } } }
      },
      getSession: async () => ({ data: { session: { access_token: 't' } } }),
    },
    realtime: {
      setAuth: async () => {
        rt.order.push('setAuth')
      },
    },
    from: rt.from,
    channel: (name: string) => {
      rt.order.push(`channel:${name}`)
      const chain = {
        on: (_type: string, cfg: { event: string }, handler: Handler) => {
          rt.handlers[cfg.event] = handler
          rt.filters[cfg.event] = cfg
          return chain
        },
        subscribe: (cb: (s: string) => void) => {
          rt.order.push('subscribe')
          rt.status = cb
          return chain
        },
      }
      return chain
    },
    removeChannel: () => {
      rt.removed++
    },
  }),
}))
vi.mock('@/lib/chat/client', () => client)

import { useSalaRealtime } from '@/components/chat/sala/useSalaRealtime'

const ME = 'u1'
const OTHER = { id: 'u2', username: 'lucia_lee', avatar_color: '#000', avatar_initials: 'LL' }
const msg = (id: string, sender: string, at: string): Message => ({ id, content: `texto ${id}`, sender_id: sender, created_at: at, users: null })

beforeEach(() => {
  rt.order = []
  rt.handlers = {}
  rt.filters = {}
  rt.status = null
  rt.removed = 0
  rt.from.mockReset()
  client.fetchNewerMessages.mockReset()
  client.fetchNewerMessages.mockResolvedValue({ messages: [], hasMore: false })
})

function setup(initial: Message[] = [msg('a', 'u2', '2026-12-02T10:00:00.000Z')], near = true) {
  const onArrived = vi.fn()
  const onRemoved = vi.fn()
  const markConversationRead = vi.fn()
  const scrollToBottom = vi.fn()
  const isNearBottom = () => near
  const hook = renderHook(() => {
    const [messages, setMessages] = useState<Message[]>(initial)
    const realtime = useSalaRealtime({
      conversationId: 'c1',
      currentUserId: ME,
      otherUser: OTHER,
      messages,
      ready: true,
      setMessages,
      onArrived,
      onRemoved,
      isNearBottom,
      scrollToBottom,
      markConversationRead,
    })
    return { messages, setMessages, ...realtime }
  })
  return { ...hook, onArrived, onRemoved, markConversationRead }
}

describe('useSalaRealtime', () => {
  it('aplica el token antes de unirse (C12) y escucha INSERT de la conversación y DELETE', async () => {
    const { unmount } = setup()
    await waitFor(() => expect(rt.order).toContain('subscribe'))
    expect(rt.order.indexOf('setAuth')).toBeLessThan(rt.order.indexOf('channel:conversation:c1'))
    expect(rt.filters.INSERT).toMatchObject({ table: 'messages', filter: 'conversation_id=eq.c1' })
    expect(rt.filters.DELETE).toMatchObject({ table: 'messages' })
    unmount()
    expect(rt.removed).toBe(1)
  })

  it('un mensaje del otro entra con su autor sin consultar (C24), marca leído y avisa', async () => {
    const { result, onArrived, markConversationRead } = setup()
    await waitFor(() => expect(rt.handlers.INSERT).toBeTruthy())
    act(() => rt.handlers.INSERT({ new: { id: 'b', content: 'hola', sender_id: 'u2', created_at: '2026-12-02T10:01:00.000Z' } }))
    expect(result.current.messages.map((m) => m.id)).toEqual(['a', 'b'])
    expect(result.current.messages[1].users?.username).toBe('lucia_lee')
    expect(rt.from).not.toHaveBeenCalled()
    expect(markConversationRead).toHaveBeenCalledWith('c1')
    expect(onArrived).toHaveBeenCalledWith([expect.objectContaining({ id: 'b' })], true)
    // Repetido (eco o recuperado): no entra dos veces ni vuelve a avisar.
    act(() => rt.handlers.INSERT({ new: { id: 'b', content: 'hola', sender_id: 'u2', created_at: '2026-12-02T10:01:00.000Z' } }))
    expect(result.current.messages).toHaveLength(2)
    expect(onArrived).toHaveBeenCalledTimes(1)
  })

  it('leyendo arriba: avisa con follow=false', async () => {
    const { onArrived } = setup(undefined, false)
    await waitFor(() => expect(rt.handlers.INSERT).toBeTruthy())
    act(() => rt.handlers.INSERT({ new: { id: 'b', content: 'hola', sender_id: 'u2', created_at: '2026-12-02T10:01:00.000Z' } }))
    expect(onArrived).toHaveBeenCalledWith([expect.objectContaining({ id: 'b' })], false)
  })

  it('el eco de lo tuyo no avisa', async () => {
    const { result, onArrived } = setup()
    await waitFor(() => expect(rt.handlers.INSERT).toBeTruthy())
    act(() => rt.handlers.INSERT({ new: { id: 'm', content: 'mío', sender_id: ME, created_at: '2026-12-02T10:01:00.000Z' } }))
    expect(result.current.messages.map((m) => m.id)).toEqual(['a', 'm'])
    expect(onArrived).not.toHaveBeenCalled()
  })

  it('DELETE: quita el que está (avisando antes) e ignora los de otras conversaciones', async () => {
    const { result, onRemoved } = setup([msg('a', 'u2', '2026-12-02T10:00:00.000Z'), msg('b', 'u2', '2026-12-02T10:01:00.000Z')])
    await waitFor(() => expect(rt.handlers.DELETE).toBeTruthy())
    act(() => rt.handlers.DELETE({ old: { id: 'zzz' } }))
    expect(onRemoved).not.toHaveBeenCalled()
    act(() => rt.handlers.DELETE({ old: { id: 'a' } }))
    expect(onRemoved).toHaveBeenCalledWith('a')
    expect(result.current.messages.map((m) => m.id)).toEqual(['b'])
  })

  it('al unirse pide lo que llegó desde el más nuevo, por páginas', async () => {
    client.fetchNewerMessages
      .mockResolvedValueOnce({ messages: [msg('b', 'u2', '2026-12-02T10:01:00.000Z')], hasMore: true })
      .mockResolvedValueOnce({ messages: [msg('c', 'u2', '2026-12-02T10:02:00.000Z')], hasMore: false })
    const { result, onArrived } = setup()
    await waitFor(() => expect(rt.status).toBeTruthy())
    await act(async () => rt.status!('SUBSCRIBED'))
    await waitFor(() => expect(result.current.messages.map((m) => m.id)).toEqual(['a', 'b', 'c']))
    expect(client.fetchNewerMessages).toHaveBeenNthCalledWith(1, 'c1', '2026-12-02T10:00:00.000Z', 'a')
    expect(client.fetchNewerMessages).toHaveBeenNthCalledWith(2, 'c1', '2026-12-02T10:01:00.000Z', 'b')
    expect(result.current.messages[1].users?.username).toBe('lucia_lee')
    expect(onArrived).toHaveBeenCalledWith([expect.objectContaining({ id: 'b' }), expect.objectContaining({ id: 'c' })], true)
  })

  it('conexión: «perdida» solo si estuvo viva; al volver, recupera', async () => {
    const { result } = setup()
    await waitFor(() => expect(rt.status).toBeTruthy())
    await act(async () => rt.status!('CHANNEL_ERROR'))
    expect(result.current.connection).toBe('connecting')
    await act(async () => rt.status!('SUBSCRIBED'))
    expect(result.current.connection).toBe('live')
    await act(async () => rt.status!('TIMED_OUT'))
    expect(result.current.connection).toBe('lost')
    client.fetchNewerMessages.mockClear()
    await act(async () => rt.status!('SUBSCRIBED'))
    expect(result.current.connection).toBe('live')
    expect(client.fetchNewerMessages).toHaveBeenCalledTimes(1)
  })

  it('tras un corte, lo que escribiste tú no tapa lo que te perdiste', async () => {
    const { result } = setup()
    await waitFor(() => expect(rt.status).toBeTruthy())
    await act(async () => rt.status!('SUBSCRIBED'))
    await act(async () => rt.status!('CHANNEL_ERROR'))
    // Tu mensaje se envía por HTTP, después de uno del otro que no llegó.
    act(() => result.current.setMessages((prev) => [...prev, msg('mio', ME, '2026-12-02T10:05:00.000Z')]))
    client.fetchNewerMessages.mockClear()
    client.fetchNewerMessages.mockResolvedValueOnce({
      messages: [msg('suyo', 'u2', '2026-12-02T10:04:00.000Z'), msg('mio', ME, '2026-12-02T10:05:00.000Z')],
      hasMore: false,
    })
    await act(async () => rt.status!('SUBSCRIBED'))
    expect(client.fetchNewerMessages).toHaveBeenCalledWith('c1', '2026-12-02T10:00:00.000Z', 'a')
    // En orden de envío y sin repetir el tuyo.
    expect(result.current.messages.map((m) => m.id)).toEqual(['a', 'suyo', 'mio'])
  })

  it('si la recuperación falla, la siguiente vuelve a pedir desde el mismo sitio', async () => {
    setup()
    await waitFor(() => expect(rt.status).toBeTruthy())
    client.fetchNewerMessages.mockRejectedValueOnce(new Error('sin red'))
    await act(async () => rt.status!('SUBSCRIBED'))
    act(() => rt.handlers.INSERT({ new: { id: 'c', content: 'x', sender_id: 'u2', created_at: '2026-12-02T10:06:00.000Z' } }))
    await act(async () => void window.dispatchEvent(new Event('online')))
    expect(client.fetchNewerMessages).toHaveBeenLastCalledWith('c1', '2026-12-02T10:00:00.000Z', 'a')
  })

  it('conversación vacía: también recupera el primer mensaje', async () => {
    client.fetchNewerMessages.mockResolvedValueOnce({ messages: [msg('b', 'u2', '2026-12-02T10:01:00.000Z')], hasMore: false })
    const { result } = setup([])
    await waitFor(() => expect(rt.status).toBeTruthy())
    await act(async () => rt.status!('SUBSCRIBED'))
    expect(result.current.messages.map((m) => m.id)).toEqual(['b'])
  })

  it('al volver a la pestaña o recuperar la red, recupera', async () => {
    setup()
    await waitFor(() => expect(rt.status).toBeTruthy())
    client.fetchNewerMessages.mockClear()
    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'))
    })
    expect(client.fetchNewerMessages).toHaveBeenCalledTimes(1)
    await act(async () => {
      window.dispatchEvent(new Event('online'))
    })
    expect(client.fetchNewerMessages).toHaveBeenCalledTimes(2)
  })
})
