// ============================================================
// KULTURA — `useSalaSend` (fase 8.5 C5, [Q7], C18): envío optimista con
// estado; si falla, el mensaje se queda como no enviado con «Reintentar» y
// «Descartar», y el borrador nunca se pisa.
// ============================================================

import { useState } from 'react'
import { act, renderHook, waitFor } from '@testing-library/react'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { ApiError } from '@/lib/api/client'

const client = vi.hoisted(() => ({ sendChatMessage: vi.fn() }))
vi.mock('@/lib/chat/client', () => client)
vi.mock('@/lib/push/offer', () => ({ offerPushInContext: vi.fn() }))

import { useSalaSend } from '@/components/chat/sala/useSalaSend'
import type { Message } from '@/app/[locale]/(app)/chat/[id]/_components/conversation'

const real = (id: string, content: string) => ({ id, content, sender_id: 'u1', created_at: '2026-12-02T10:00:00.000Z' })

beforeEach(() => {
  client.sendChatMessage.mockReset()
})

function setup() {
  const scrollToBottom = vi.fn()
  const onCannotMessage = vi.fn()
  const hook = renderHook(() => {
    const [messages, setMessages] = useState<Message[]>([])
    const send = useSalaSend({ conversationId: 'c1', currentUserId: 'u1', messages, setMessages, scrollToBottom, onCannotMessage })
    return { messages, ...send }
  })
  return { ...hook, onCannotMessage }
}

describe('useSalaSend', () => {
  it('entra al momento como «enviando» y se cambia por el de verdad', async () => {
    let resolve: (v: unknown) => void = () => {}
    client.sendChatMessage.mockReturnValueOnce(new Promise((r) => (resolve = r)))
    const { result } = setup()
    act(() => result.current.setText('  hola  '))
    act(() => {
      expect(result.current.send()).toBe(true)
    })
    expect(result.current.text).toBe('')
    const temp = result.current.messages[0]
    expect(temp.id.startsWith('temp-')).toBe(true)
    expect(temp.content).toBe('hola')
    expect(result.current.pending[temp.id]).toBe('sending')
    expect(client.sendChatMessage).toHaveBeenCalledWith('c1', 'hola')

    await act(async () => resolve(real('m1', 'hola')))
    expect(result.current.messages.map((m) => m.id)).toEqual(['m1'])
    expect(result.current.pending).toEqual({})
  })

  it('vacío o solo espacios: no envía', () => {
    const { result } = setup()
    act(() => result.current.setText('   '))
    act(() => {
      expect(result.current.send()).toBe(false)
    })
    expect(client.sendChatMessage).not.toHaveBeenCalled()
  })

  it('si falla, se queda como no enviado y el borrador que escribes no se pisa', async () => {
    client.sendChatMessage.mockRejectedValueOnce(new Error('red'))
    const { result, onCannotMessage } = setup()
    act(() => result.current.setText('primero'))
    act(() => {
      result.current.send()
    })
    act(() => result.current.setText('segundo a medias'))
    const id = result.current.messages[0].id
    await waitFor(() => expect(result.current.pending[id]).toBe('failed'))
    expect(result.current.messages[0].content).toBe('primero')
    expect(result.current.text).toBe('segundo a medias')
    expect(onCannotMessage).not.toHaveBeenCalled()
  })

  it('Reintentar vuelve a enviar el mismo texto; si sale, queda como enviado', async () => {
    client.sendChatMessage.mockRejectedValueOnce(new Error('red')).mockResolvedValueOnce(real('m2', 'otra vez'))
    const { result } = setup()
    act(() => result.current.setText('otra vez'))
    act(() => {
      result.current.send()
    })
    const id = result.current.messages[0].id
    await waitFor(() => expect(result.current.pending[id]).toBe('failed'))
    await act(async () => {
      result.current.retry(id)
    })
    await waitFor(() => expect(result.current.messages.map((m) => m.id)).toEqual(['m2']))
    expect(client.sendChatMessage).toHaveBeenNthCalledWith(2, 'c1', 'otra vez')
    expect(result.current.pending).toEqual({})
  })

  it('Descartar lo quita', async () => {
    client.sendChatMessage.mockRejectedValueOnce(new Error('red'))
    const { result } = setup()
    act(() => result.current.setText('adiós'))
    act(() => {
      result.current.send()
    })
    const id = result.current.messages[0].id
    await waitFor(() => expect(result.current.pending[id]).toBe('failed'))
    act(() => result.current.discard(id))
    expect(result.current.messages).toEqual([])
    expect(result.current.pending).toEqual({})
  })

  it('si ya no se puede escribir, lo dice (F-11) y el mensaje queda como no enviado', async () => {
    client.sendChatMessage.mockRejectedValueOnce(new ApiError('forbidden', 403, { message: 'cannot_message' }))
    const { result, onCannotMessage } = setup()
    act(() => result.current.setText('¿sigues ahí?'))
    act(() => {
      result.current.send()
    })
    const id = result.current.messages[0].id
    await waitFor(() => expect(result.current.pending[id]).toBe('failed'))
    expect(onCannotMessage).toHaveBeenCalledTimes(1)
  })
})
