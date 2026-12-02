'use client'

// ============================================================
// KULTURA — Tiempo real de una conversación en «Sala» (fase 8.5 C6)
//
// - Se une con el token ya aplicado (`joinWithAuth`, C12).
// - `INSERT` de esta conversación: el autor sale de lo que ya se sabe (tú o
//   el otro), sin consultar `users` (C24).
// - `DELETE`: un mensaje que el otro borra desaparece también aquí (C11).
//   Realtime no filtra los `DELETE` por conversación (solo trae el id): se
//   quita si está en la lista; si no, no se hace nada.
// - Recuperar lo perdido (C11): al unirse (lo que llegó entre la carga y la
//   suscripción), al volver a unirse tras perder la conexión, al volver a la
//   pestaña y al recuperar la red, se piden los que faltan
//   (`GET /api/chat/[id]?after=`).
// - Conexión: «perdida» solo si estuvo viva y se cae (en el simulado sin
//   websocket, o mientras se conecta, no se avisa de nada).
//
// Qué hacer con lo que llega (seguir abajo, «N mensajes nuevos», anunciar)
// lo decide quien lo usa (`onArrived`).
// ============================================================

import { useCallback, useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react'
import { createClient } from '@/lib/supabase/client'
import { joinWithAuth, type ChannelStatus } from '@/lib/supabase/join-with-auth'
import { fetchNewerMessages } from '@/lib/chat/client'
import { isTempMessage, mergeIncoming, type Message, type OtherUser } from '@/app/[locale]/(app)/chat/[id]/_components/conversation'

export type Connection = 'connecting' | 'live' | 'lost'

/** Páginas como mucho al recuperar (100 mensajes cada una). */
const MAX_CATCH_UP_PAGES = 5

interface Options {
  conversationId: string
  currentUserId: string
  otherUser: OtherUser | null
  messages: Message[]
  /** La carga inicial ya terminó: hasta entonces no hay de dónde recuperar. */
  ready: boolean
  setMessages: Dispatch<SetStateAction<Message[]>>
  /** Llegan mensajes del otro: `follow` dice si quien lee estaba al final. */
  onArrived: (arrived: Message[], follow: boolean) => void
  /** El otro ha borrado un mensaje que estaba en la lista (antes de quitarlo). */
  onRemoved: (id: string) => void
  isNearBottom: () => boolean
  scrollToBottom: () => void
  markConversationRead: (conversationId: string) => void
}

export function useSalaRealtime({
  conversationId,
  currentUserId,
  otherUser,
  messages,
  ready,
  setMessages,
  onArrived,
  onRemoved,
  isNearBottom,
  scrollToBottom,
  markConversationRead,
}: Options) {
  const [connection, setConnection] = useState<Connection>('connecting')

  // Lo último de cada cosa, para los manejadores del canal (que no se
  // vuelven a crear con cada render).
  const latest = useRef({ messages, ready, otherUser, onArrived, onRemoved, isNearBottom, scrollToBottom, markConversationRead })
  latest.current = { messages, ready, otherUser, onArrived, onRemoved, isNearBottom, scrollToBottom, markConversationRead }

  /** El autor sin consulta (C24): tú (la lista dice «Tú») o el otro. */
  const authorOf = useCallback(
    (senderId: string | null): Message['users'] => {
      const other = latest.current.otherUser
      if (senderId && other && senderId === other.id) {
        return { username: other.username, avatar_color: other.avatar_color, avatar_initials: other.avatar_initials }
      }
      return null
    },
    []
  )

  /** Mete lo que llega (sin repetir) y avisa de lo que es del otro. */
  const receive = useCallback(
    (incoming: Message[]) => {
      const { messages: current, isNearBottom: nearBottom, scrollToBottom: toBottom } = latest.current
      if (incoming.length === 0) return
      const known = new Set(current.map((m) => m.id))
      const fresh = incoming.filter((m) => !known.has(m.id))
      if (fresh.length === 0) return
      // Se mira antes de añadirlos: con ellos ya pintados, la lista estaría
      // «lejos» del final aunque estuvieras abajo del todo.
      const follow = nearBottom()
      setMessages((prev) => fresh.reduce((acc, m) => mergeIncoming(acc, m, currentUserId), prev))
      const theirs = fresh.filter((m) => m.sender_id !== currentUserId)
      if (follow) setTimeout(toBottom, 50)
      if (theirs.length > 0) {
        latest.current.markConversationRead(conversationId)
        latest.current.onArrived(theirs, follow)
      }
    },
    [conversationId, currentUserId, setMessages]
  )

  /** Pide lo que llegó después del más nuevo que se tiene. */
  const catchUp = useCallback(async () => {
    if (!latest.current.ready) return
    const real = latest.current.messages.filter((m) => !isTempMessage(m))
    let last = real[real.length - 1]
    if (!last) return
    const found: Message[] = []
    try {
      for (let page = 0; page < MAX_CATCH_UP_PAGES; page++) {
        const { messages: newer, hasMore } = await fetchNewerMessages(conversationId, last.created_at, last.id)
        found.push(...newer.map((m) => ({ ...m, users: m.users ?? authorOf(m.sender_id) })))
        if (!hasMore || newer.length === 0) break
        last = found[found.length - 1]
      }
    } catch {
      // Sin red: se volverá a intentar al reconectar o al volver a la pestaña.
    }
    receive(found)
  }, [conversationId, authorOf, receive])

  useEffect(() => {
    const supabase = createClient()
    let wasLive = false
    const leave = joinWithAuth(
      supabase,
      () =>
        supabase
          .channel(`conversation:${conversationId}`)
          .on(
            'postgres_changes',
            { event: 'INSERT', schema: 'public', table: 'messages', filter: `conversation_id=eq.${conversationId}` },
            (payload) => {
              const row = payload.new as Omit<Message, 'users'>
              receive([{ ...row, users: authorOf(row.sender_id) }])
            }
          )
          .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'messages' }, (payload) => {
            const id = (payload.old as { id?: string } | null)?.id
            if (!id || !latest.current.messages.some((m) => m.id === id)) return
            latest.current.onRemoved(id)
            setMessages((prev) => prev.filter((m) => m.id !== id))
          }),
      (status: ChannelStatus) => {
        if (status === 'SUBSCRIBED') {
          wasLive = true
          setConnection('live')
          // Lo que llegó mientras no se escuchaba (al abrir o tras un corte).
          void catchUp()
        } else if (wasLive) {
          setConnection('lost')
        }
      }
    )
    return leave
  }, [conversationId, authorOf, catchUp, receive, setMessages])

  // Al volver a la pestaña o recuperar la red.
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'visible') void catchUp()
    }
    const onOnline = () => void catchUp()
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('online', onOnline)
    return () => {
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('online', onOnline)
    }
  }, [catchUp])

  // Cuando termina la carga inicial: lo que llegó entre la carga y la suscripción.
  useEffect(() => {
    if (ready && connection === 'live') void catchUp()
    // eslint-disable-next-line react-hooks/exhaustive-deps -- solo al quedar lista la carga
  }, [ready])

  return { connection, catchUp }
}
