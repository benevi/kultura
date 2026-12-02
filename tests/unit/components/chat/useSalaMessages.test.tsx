// ============================================================
// KULTURA — `useSalaMessages` (fase 8.5 C4): «Ver anteriores» pide con el
// cursor (created_at, id) del más antiguo (C25), dice cuántos y cuál es el
// primero (C6) y, si falla, lo deja junto al botón.
// ============================================================

import { act, renderHook, waitFor } from '@testing-library/react'
import { describe, it, expect, vi, beforeEach } from 'vitest'

const client = vi.hoisted(() => ({ fetchMessages: vi.fn() }))
vi.mock('@/lib/chat/client', () => client)

import { useSalaMessages } from '@/components/chat/sala/useSalaMessages'

const m = (id: string, at: string) => ({ id, content: id, sender_id: 'u2', created_at: at, users: null })

beforeEach(() => {
  client.fetchMessages.mockReset()
})

function setup() {
  // Funciones estables, como en la página (si no, cada render volvería a cargar).
  const markConversationRead = vi.fn()
  const scrollToBottom = vi.fn()
  const hook = renderHook(() => useSalaMessages({ conversationId: 'c1', scrollToBottom, markConversationRead }))
  return { ...hook, markConversationRead }
}

describe('useSalaMessages', () => {
  it('carga, marca leído y pide los anteriores con el cursor (created_at, id)', async () => {
    client.fetchMessages.mockResolvedValueOnce({
      messages: [m('b', '2026-12-01T10:00:00.000Z'), m('c', '2026-12-01T11:00:00.000Z')],
      hasMore: true,
    })
    const { result, markConversationRead } = setup()
    await waitFor(() => expect(result.current.loading).toBe(false))
    expect(markConversationRead).toHaveBeenCalledWith('c1')
    expect(result.current.hasMore).toBe(true)

    client.fetchMessages.mockResolvedValueOnce({
      messages: [m('z', '2026-11-30T10:00:00.000Z'), m('a', '2026-12-01T10:00:00.000Z'), m('b', '2026-12-01T10:00:00.000Z')],
      hasMore: false,
    })
    await act(async () => {
      await result.current.loadOlder()
    })
    expect(client.fetchMessages).toHaveBeenLastCalledWith('c1', '2026-12-01T10:00:00.000Z', 'b')
    // «b» ya estaba: llegan dos nuevos y el primero es «z».
    expect(result.current.older).toEqual({ count: 2, firstId: 'z' })
    expect(result.current.messages.map((x) => x.id)).toEqual(['z', 'a', 'b', 'c'])
    expect(result.current.hasMore).toBe(false)
  })

  it('el cursor salta los que se están enviando', async () => {
    client.fetchMessages.mockResolvedValueOnce({ messages: [m('b', '2026-12-01T10:00:00.000Z')], hasMore: true })
    const { result } = setup()
    await waitFor(() => expect(result.current.loading).toBe(false))
    act(() => result.current.setMessages((prev) => [m('temp-1', '2026-11-01T00:00:00.000Z'), ...prev]))
    client.fetchMessages.mockResolvedValueOnce({ messages: [], hasMore: false })
    await act(async () => {
      await result.current.loadOlder()
    })
    expect(client.fetchMessages).toHaveBeenLastCalledWith('c1', '2026-12-01T10:00:00.000Z', 'b')
    expect(result.current.older).toEqual({ count: 0, firstId: null })
  })

  it('si fallan los anteriores, `olderError` y los mensajes no cambian', async () => {
    client.fetchMessages.mockResolvedValueOnce({ messages: [m('b', '2026-12-01T10:00:00.000Z')], hasMore: true })
    const { result } = setup()
    await waitFor(() => expect(result.current.loading).toBe(false))
    client.fetchMessages.mockRejectedValueOnce(new Error('red'))
    await act(async () => {
      await result.current.loadOlder()
    })
    expect(result.current.olderError).toBe(true)
    expect(result.current.messages.map((x) => x.id)).toEqual(['b'])
    expect(result.current.loadingOlder).toBe(false)
  })

  it('si falla la carga, `loadError`', async () => {
    client.fetchMessages.mockRejectedValueOnce(new Error('red'))
    const { result } = setup()
    await waitFor(() => expect(result.current.loadError).toBe(true))
    expect(result.current.loading).toBe(false)
  })
})
