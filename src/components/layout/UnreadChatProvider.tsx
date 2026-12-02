'use client'

// ============================================================
// KULTURA — UnreadChatProvider (E96)
// Contexto global del badge de mensajes no leídos.
// Count inicial vía /api/chat/unread + suscripción realtime
// a INSERT en messages (sin filtro; RLS limita a mis conversaciones).
// Al recibir un mensaje ajeno fuera de la conversación abierta se
// refetchea el count (no incremento local: robusto ante carreras).
// ============================================================

import { createContext, useContext, useState, useEffect, useRef, useCallback, startTransition } from 'react'
import { usePathname } from '@/i18n/navigation'
import { createClient } from '@/lib/supabase/client'
import { fetchUnreadCount, markChatRead } from '@/lib/chat/client'
import { joinWithAuth } from '@/lib/supabase/join-with-auth'

/** Un mensaje ajeno que acaba de llegar, en cualquier conversación. */
export type IncomingListener = (message: { conversation_id: string; sender_id: string }) => void

interface UnreadChatContextValue {
  unreadCount: number
  refreshUnread: () => Promise<void>
  /** Marca la conversación como leída (POST /api/chat/[id]/read) y refetchea el badge. */
  markConversationRead: (conversationId: string) => Promise<void>
  /** Avisa de cada mensaje ajeno que llega (fase 8.5 C6, C26). Devuelve la baja. */
  subscribeIncoming: (listener: IncomingListener) => () => void
}

const UnreadChatContext = createContext<UnreadChatContextValue>({
  unreadCount: 0,
  refreshUnread: async () => {},
  markConversationRead: async () => {},
  subscribeIncoming: () => () => {},
})

export function useUnreadChat(): UnreadChatContextValue {
  return useContext(UnreadChatContext)
}

interface Props {
  userId: string
  children: React.ReactNode
}

export function UnreadChatProvider({ userId, children }: Props) {
  const [unreadCount, setUnreadCount] = useState(0)
  const pathname = usePathname()
  // Ref para leer el pathname actual dentro del callback realtime sin resuscribir.
  const pathnameRef = useRef(pathname)
  pathnameRef.current = pathname
  const incomingRef = useRef(new Set<IncomingListener>())

  const refreshUnread = useCallback(async () => {
    try {
      const { count } = await fetchUnreadCount()
      // En una transición (fase 8.5 C1): la cuenta suele llegar mientras React
      // aún hidrata la página. Un cambio urgente del contexto obligaba a tirar
      // el HTML del servidor de los `Suspense` sin hidratar y pintarlos otra
      // vez en el cliente (a quien tenía mensajes sin leer, Inicio se repintaba
      // entero). Como transición, React acaba de hidratar y luego la aplica.
      startTransition(() => setUnreadCount(count))
    } catch {
      // silencioso: el badge conserva el último valor conocido
    }
  }, [])

  const markConversationRead = useCallback(async (conversationId: string) => {
    try {
      await markChatRead(conversationId)
    } catch {
      // silencioso (demo, sin red): el badge se recalcula igual
    }
    await refreshUnread()
  }, [refreshUnread])

  // Count inicial
  useEffect(() => { refreshUnread() }, [refreshUnread])

  // Suscripción realtime global, con el token aplicado antes de unirse
  // (`joinWithAuth`, C12: el porqué está allí).
  useEffect(() => {
    const supabase = createClient()
    return joinWithAuth(supabase, () =>
      supabase.channel(`unread-messages:${userId}`).on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'messages' },
        (payload) => {
          const msg = payload.new as { conversation_id: string; sender_id: string }
          if (msg.sender_id === userId) return
          // Fase 8.5 C6 (C26): la lista de conversaciones se entera.
          for (const listener of incomingRef.current) listener(msg)
          // Conversación abierta: la conversación la marca leída; no cuenta.
          if (pathnameRef.current === `/chat/${msg.conversation_id}`) return
          refreshUnread()
        }
      )
    )
  }, [userId, refreshUnread])

  const subscribeIncoming = useCallback((listener: IncomingListener) => {
    incomingRef.current.add(listener)
    return () => {
      incomingRef.current.delete(listener)
    }
  }, [])

  return (
    <UnreadChatContext.Provider value={{ unreadCount, refreshUnread, markConversationRead, subscribeIncoming }}>
      {children}
    </UnreadChatContext.Provider>
  )
}
