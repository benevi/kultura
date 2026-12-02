import { useEffect, type Dispatch, type SetStateAction } from 'react'
import { createClient } from '@/lib/supabase/client'
import { joinWithAuth } from '@/lib/supabase/join-with-auth'
import { mergeIncoming, type Message } from './conversation'

interface Options {
  conversationId: string
  currentUserId: string
  setMessages: Dispatch<SetStateAction<Message[]>>
  scrollToBottom: () => void
  /** C0c: si quien lee está arriba, un mensaje nuevo no le baja al final. */
  isNearBottom: () => boolean
  markConversationRead: (conversationId: string) => void
}

/** Mensajes nuevos por realtime (Supabase), con el perfil de quien escribe. */
export function useRealtimeMessages({
  conversationId,
  currentUserId,
  setMessages,
  scrollToBottom,
  isNearBottom,
  markConversationRead,
}: Options) {
  useEffect(() => {
    const supabase = createClient()
    // C12 (fase 8.5 C6): con el token aplicado antes de unirse. Sin esperar,
    // al abrir la conversación directamente el canal se unía como anónimo y
    // no recibía nada.
    return joinWithAuth(supabase, () =>
      supabase.channel(`conversation:${conversationId}`).on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'messages',
          filter: `conversation_id=eq.${conversationId}`,
        },
        async (payload) => {
          const newMsg = payload.new as Omit<Message, 'users'>
          // Fetch sender info
          const { data: senderData } = await supabase
            .from('users')
            .select('username, avatar_color, avatar_initials')
            .eq('id', newMsg.sender_id ?? '') // un INSERT siempre trae autor
            .maybeSingle()

          const fullMsg: Message = {
            ...newMsg,
            users: senderData ?? null,
          }
          // Sin duplicar el añadido al enviar; el eco propio reemplaza al
          // temporal si llega antes que la respuesta del POST.
          // Se mira antes de añadirlo: con el mensaje ya pintado, la lista
          // estaría «lejos» del final aunque estuvieras abajo del todo.
          const follow = isNearBottom()
          setMessages(prev => mergeIncoming(prev, fullMsg, currentUserId))
          if (follow) setTimeout(scrollToBottom, 50)
          // E96: mensaje ajeno recibido con el chat abierto → marcar leído
          // para que no cuente en el badge global de no-leídos.
          if (fullMsg.sender_id !== currentUserId) {
            markConversationRead(conversationId)
          }
        }
      )
    )
  }, [conversationId, scrollToBottom, isNearBottom, currentUserId, markConversationRead, setMessages])
}
