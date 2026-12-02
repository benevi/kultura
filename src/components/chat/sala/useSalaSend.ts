'use client'

// ============================================================
// KULTURA — Enviar en «Sala» (fase 8.5 C5, [Q7], C18)
//
// Envío optimista con estado en la burbuja: el mensaje entra al momento como
// «Enviando…»; si falla, se queda en su sitio como «No se ha enviado» con
// «Reintentar» y «Descartar». El borrador nunca se pisa: el texto que falló
// vive en su burbuja, no vuelve al campo. Se puede seguir escribiendo y
// enviando mientras otro mensaje está en camino.
//
// Si el servidor dice que ya no se puede escribir, el mensaje se queda como
// no enviado y el campo da paso al aviso con la causa (`onCannotMessage`).
// ============================================================

import { useCallback, useRef, useState, type Dispatch, type SetStateAction } from 'react'
import { ApiError } from '@/lib/api/client'
import { sendChatMessage } from '@/lib/chat/client'
import { CHAT_ERRORS } from '@/lib/chat/errors'
import { offerPushInContext } from '@/lib/push/offer'
import { TEMP_PREFIX, type Message } from '@/app/[locale]/(app)/chat/[id]/_components/conversation'

export type SendState = 'sending' | 'failed'

interface Options {
  conversationId: string
  currentUserId: string
  messages: Message[]
  setMessages: Dispatch<SetStateAction<Message[]>>
  scrollToBottom: () => void
  /** El servidor dice que ya no se puede escribir (F-11). */
  onCannotMessage: () => void
  /** Un envío ha fallado (fase 8.5 C6: se anuncia fuera del log, que ya no habla solo). */
  onFailed?: () => void
}

export function useSalaSend({ conversationId, currentUserId, messages, setMessages, scrollToBottom, onCannotMessage, onFailed }: Options) {
  const [text, setText] = useState('')
  const [pending, setPending] = useState<Record<string, SendState>>({})
  const seq = useRef(0)

  const mark = useCallback((id: string, state: SendState | null) => {
    setPending((prev) => {
      const next = { ...prev }
      if (state) next[id] = state
      else delete next[id]
      return next
    })
  }, [])

  const deliver = useCallback(
    async (tempId: string, content: string) => {
      mark(tempId, 'sending')
      try {
        const real = await sendChatMessage(conversationId, content)
        // Si el eco de tiempo real ya lo cambió por el de verdad, no hay nada que hacer.
        setMessages((prev) => prev.map((m) => (m.id === tempId ? { ...real, users: null } : m)))
        mark(tempId, null)
        offerPushInContext('chat')
      } catch (err) {
        mark(tempId, 'failed')
        onFailed?.()
        if (err instanceof ApiError && err.code === 'forbidden' && err.message === CHAT_ERRORS.cannotMessage) {
          onCannotMessage()
        }
      }
    },
    [conversationId, mark, onCannotMessage, onFailed, setMessages]
  )

  /** Envía el borrador. Devuelve `false` si no había nada que enviar. */
  const send = useCallback(() => {
    const content = text.trim()
    if (!content) return false
    setText('')
    seq.current += 1
    const tempId = `${TEMP_PREFIX}${Date.now()}-${seq.current}`
    const temp: Message = {
      id: tempId,
      content,
      sender_id: currentUserId,
      created_at: new Date().toISOString(),
      users: null,
    }
    setMessages((prev) => [...prev, temp])
    setTimeout(scrollToBottom, 50)
    void deliver(tempId, content)
    return true
  }, [currentUserId, deliver, scrollToBottom, setMessages, text])

  const retry = useCallback(
    (id: string) => {
      const message = messages.find((m) => m.id === id)
      if (!message || pending[id] !== 'failed') return
      void deliver(id, message.content)
    },
    [deliver, messages, pending]
  )

  const discard = useCallback(
    (id: string) => {
      setMessages((prev) => prev.filter((m) => m.id !== id))
      mark(id, null)
    },
    [mark, setMessages]
  )

  return { text, setText, pending, send, retry, discard }
}
