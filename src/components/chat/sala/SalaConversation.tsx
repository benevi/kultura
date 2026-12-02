'use client'

// ============================================================
// KULTURA — Una conversación en «Sala» (fase 8.5 C3, bandera SALA_CHAT)
//
// El armazón: la cabecera de «Sala» (`SalaConversationHeader`) y, debajo, los
// mensajes y el campo de escribir de hoy (los mismos ganchos y piezas que
// `ConversationClient`), hasta C4 y C5.
//
// - A pantalla completa: el alto es la pantalla menos la cabecera fija
//   (`--app-header-h`) y, en el móvil, la barra inferior. Sin el pie del
//   armazón ([Q12]): lo quita `chat.css` mientras esta pantalla está puesta;
//   «Volver a mensajes» lleva a la lista, que sí lo tiene (enlaces legales).
//
// Solo se carga con `next/dynamic` (`SalaConversationLazy`).
// ============================================================

import '@/styles/sala/tokens.css'
import '@/styles/sala/fonts.css'
import '@/styles/sala/chat.css'

import { useCallback, useState } from 'react'
import { useUnreadChat } from '@/components/layout/UnreadChatProvider'
import { PushOffer } from '@/components/push/PushOffer'
import { LoadState } from '@/app/[locale]/(app)/chat/[id]/_components/LoadState'
import { MessageList } from '@/app/[locale]/(app)/chat/[id]/_components/MessageList'
import { MessageComposer } from '@/app/[locale]/(app)/chat/[id]/_components/MessageComposer'
import { useScrollToBottom } from '@/app/[locale]/(app)/chat/[id]/_components/useScrollToBottom'
import { useConversationMessages } from '@/app/[locale]/(app)/chat/[id]/_components/useConversationMessages'
import { useRealtimeMessages } from '@/app/[locale]/(app)/chat/[id]/_components/useRealtimeMessages'
import { useSendMessage } from '@/app/[locale]/(app)/chat/[id]/_components/useSendMessage'
import type { OtherUser } from '@/app/[locale]/(app)/chat/[id]/_components/conversation'
import { SalaConversationHeader } from './SalaConversationHeader'

export interface SalaConversationProps {
  conversationId: string
  /** `null`: el otro salió. */
  otherUser: OtherUser | null
  currentUserId: string
  /** Se puede escribir (amistad, sin bloqueo, el otro sigue). La base lo hace cumplir. */
  canSend: boolean
  /** Ya le he bloqueado. */
  blocked: boolean
}

export function SalaConversation({ conversationId, otherUser, currentUserId, canSend: initialCanSend, blocked }: SalaConversationProps) {
  const [canSend, setCanSend] = useState(initialCanSend)
  const { markConversationRead } = useUnreadChat()
  const { bottomRef, scrollToBottom, isNearBottom } = useScrollToBottom()

  // Orden de los efectos: primero la carga, después la suscripción en tiempo real.
  const { messages, setMessages, loading, loadError, announce, hasMore, loadingOlder, logRef, loadMessages, loadOlder } =
    useConversationMessages({ conversationId, scrollToBottom, markConversationRead })

  useRealtimeMessages({ conversationId, currentUserId, setMessages, scrollToBottom, isNearBottom, markConversationRead })

  const { text, setText, sending, handleSend } = useSendMessage({
    conversationId,
    currentUserId,
    setMessages,
    scrollToBottom,
    onCannotMessage: () => setCanSend(false),
  })

  const removeMessage = useCallback((id: string) => setMessages((prev) => prev.filter((m) => m.id !== id)), [setMessages])

  return (
    <main data-sala-chat-conversation="" data-sala-chat-full="" className="page-grid max-md:px-0 [&>*]:max-w-2xl font-sala-text text-sala-ink">
      <div className="flex h-[calc(100dvh-var(--app-header-h)-4rem-env(safe-area-inset-bottom))] flex-col md:h-[calc(100dvh-var(--app-header-h))]">
        <SalaConversationHeader
          conversationId={conversationId}
          otherUser={otherUser}
          blocked={blocked}
          onBlocked={() => setCanSend(false)}
        />

        <LoadState loading={loading} loadError={loadError} onRetry={loadMessages} />

        <MessageList
          conversationId={conversationId}
          currentUserId={currentUserId}
          otherUsername={otherUser ? otherUser.username : null}
          messages={messages}
          loading={loading}
          loadError={loadError}
          announce={announce}
          hasMore={hasMore}
          loadingOlder={loadingOlder}
          onLoadOlder={loadOlder}
          onDeleted={removeMessage}
          logRef={logRef}
          bottomRef={bottomRef}
        />

        <PushOffer placement="inline" />

        <MessageComposer canSend={canSend} text={text} onTextChange={setText} sending={sending} onSubmit={handleSend} />
      </div>
    </main>
  )
}
