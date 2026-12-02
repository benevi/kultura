'use client'

// ============================================================
// KULTURA — Una conversación en «Sala» (fase 8.5 C3, bandera SALA_CHAT)
//
// El armazón: la cabecera de «Sala» (`SalaConversationHeader`), los mensajes
// de «Sala» (`SalaMessageList`, C4) y el campo de escribir de «Sala»
// (`SalaComposer` y `useSalaSend`, C5).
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

import { useCallback, useRef, useState } from 'react'
import { useTranslations } from 'next-intl'
import { useUnreadChat } from '@/components/layout/UnreadChatProvider'
import { PushOffer } from '@/components/push/PushOffer'
import { SalaButton } from '@/components/sala/SalaButton'
import { SalaNotice } from '@/components/sala/SalaNotice'
import { useScrollToBottom } from '@/app/[locale]/(app)/chat/[id]/_components/useScrollToBottom'
import { useRealtimeMessages } from '@/app/[locale]/(app)/chat/[id]/_components/useRealtimeMessages'
import type { OtherUser } from '@/app/[locale]/(app)/chat/[id]/_components/conversation'
import { SalaConversationHeader } from './SalaConversationHeader'
import { SalaComposer } from './SalaComposer'
import { SalaMessageList } from './SalaMessageList'
import { useSalaSend } from './useSalaSend'
import { useSalaMessages } from './useSalaMessages'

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

  const t = useTranslations('chat')
  const te = useTranslations('errors')
  const composerRef = useRef<HTMLDivElement>(null)

  // Orden de los efectos: primero la carga, después la suscripción en tiempo real.
  const {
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
  } = useSalaMessages({ conversationId, scrollToBottom, markConversationRead })

  useRealtimeMessages({ conversationId, currentUserId, setMessages, scrollToBottom, isNearBottom, markConversationRead })

  const onCannotMessage = useCallback(() => setCanSend(false), [])
  const { text, setText, pending, send, retry, discard } = useSalaSend({
    conversationId,
    currentUserId,
    messages,
    setMessages,
    scrollToBottom,
    onCannotMessage,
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

        {loading ? (
          <p role="status" className="px-4 py-8 text-center sala-type-text text-sala-ink-secondary">
            {t('loadingMessages')}
          </p>
        ) : null}
        {!loading && loadError ? (
          <div className="px-4 py-6">
            <SalaNotice
              tone="error"
              live="assertive"
              action={
                <SalaButton variant="secondary" onClick={loadMessages}>
                  {te('tryAgain')}
                </SalaButton>
              }
            >
              {t('sala.messagesError')}
            </SalaNotice>
          </div>
        ) : null}

        <SalaMessageList
          conversationId={conversationId}
          currentUserId={currentUserId}
          otherUsername={otherUser ? otherUser.username : null}
          messages={messages}
          loading={loading}
          loadError={loadError}
          announce={announce}
          hasMore={hasMore}
          loadingOlder={loadingOlder}
          olderError={olderError}
          older={older}
          onLoadOlder={() => void loadOlder()}
          onDeleted={removeMessage}
          composerRef={composerRef}
          logRef={logRef}
          bottomRef={bottomRef}
          pending={pending}
          onRetry={retry}
          onDiscard={discard}
        />

        <PushOffer placement="inline" />

        <div ref={composerRef}>
          <SalaComposer
            canSend={canSend}
            otherUsername={otherUser ? otherUser.username : null}
            text={text}
            onTextChange={setText}
            onSend={send}
          />
        </div>
      </div>
    </main>
  )
}
