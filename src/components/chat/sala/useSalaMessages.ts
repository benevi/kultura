// ============================================================
// KULTURA — Los mensajes de una conversación en «Sala» (fase 8.5 C4)
// Como `useConversationMessages` (carga, reintento, página anterior), con:
//
// - «Ver anteriores» con el cursor `(created_at, id)` (C25: dos mensajes con
//   la misma marca en el borde ya no se pierden).
// - La región del log, callada mientras entran los anteriores (C6: antes el
//   lector leía hasta cien mensajes); se dice cuántos han llegado y cuál es
//   el primero, para llevarle el foco (`older`).
// - Si falla, el motivo se queda junto al botón (`olderError`), no en un aviso
//   flotante.
// ============================================================

import { useCallback, useEffect, useRef, useState } from 'react'
import { fetchMessages } from '@/lib/chat/client'
import {
  isTempMessage,
  prependOlder,
  type Message,
} from '@/app/[locale]/(app)/chat/[id]/_components/conversation'

interface Options {
  conversationId: string
  scrollToBottom: () => void
  markConversationRead: (conversationId: string) => void
}

/** Lo que ha traído «Ver anteriores»: cuántos y el primero (para el foco). */
export interface OlderLoaded {
  count: number
  firstId: string | null
}

export function useSalaMessages({ conversationId, scrollToBottom, markConversationRead }: Options) {
  const [messages, setMessages] = useState<Message[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState(false)
  // El historial entra con la región callada; a partir de ahí, cada mensaje
  // nuevo se anuncia.
  const [announce, setAnnounce] = useState(false)
  const [hasMore, setHasMore] = useState(false)
  const [loadingOlder, setLoadingOlder] = useState(false)
  const [olderError, setOlderError] = useState(false)
  const [older, setOlder] = useState<OlderLoaded | null>(null)
  const logRef = useRef<HTMLDivElement>(null)

  const loadMessages = useCallback(() => {
    setLoading(true)
    setAnnounce(false)
    setLoadError(false)
    fetchMessages(conversationId)
      .then((d) => {
        setMessages(d.messages as Message[])
        setHasMore(d.hasMore === true)
        setLoading(false)
        setTimeout(() => setAnnounce(true), 0)
        setTimeout(scrollToBottom, 50)
        markConversationRead(conversationId)
      })
      .catch(() => {
        setLoadError(true)
        setLoading(false)
      })
  }, [conversationId, scrollToBottom, markConversationRead])

  useEffect(() => {
    loadMessages()
  }, [loadMessages])

  const loadOlder = useCallback(async () => {
    const oldest = messages.find((m) => !isTempMessage(m))
    if (!oldest || loadingOlder) return
    setLoadingOlder(true)
    setOlderError(false)
    setOlder(null)
    try {
      const d = await fetchMessages(conversationId, oldest.created_at, oldest.id)
      const incoming = d.messages as Message[]
      const el = logRef.current
      const prevHeight = el?.scrollHeight ?? 0
      // Callada mientras entran: los anteriores no se leen uno a uno.
      setAnnounce(false)
      const seen = new Set(messages.map((m) => m.id))
      const fresh = incoming.filter((m) => !seen.has(m.id))
      setMessages((prev) => prependOlder(prev, incoming))
      setHasMore(d.hasMore === true)
      setOlder({ count: fresh.length, firstId: fresh[0]?.id ?? null })
      requestAnimationFrame(() => {
        if (el) el.scrollTop += el.scrollHeight - prevHeight
        setTimeout(() => setAnnounce(true), 0)
      })
    } catch {
      setOlderError(true)
    } finally {
      setLoadingOlder(false)
    }
  }, [messages, loadingOlder, conversationId])

  return {
    messages,
    setMessages,
    loading,
    loadError,
    announce,
    hasMore,
    loadingOlder,
    olderError,
    older,
    logRef,
    loadMessages,
    loadOlder,
  }
}
