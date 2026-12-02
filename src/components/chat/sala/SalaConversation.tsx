'use client'

// ============================================================
// KULTURA — Una conversación en «Sala» (fase 8.5 C3, bandera SALA_CHAT)
//
// El armazón: la cabecera de «Sala» (`SalaConversationHeader`), los mensajes
// de «Sala» (`SalaMessageList`, C4) y el campo de escribir de «Sala»
// (`SalaComposer` y `useSalaSend`, C5), con el tiempo real de «Sala»
// (`useSalaRealtime`, C6): lo que llega se anuncia corto o, si lees arriba,
// «N mensajes nuevos»; lo que el otro borra desaparece; si se pierde la
// conexión se dice, y al volver se recupera lo que faltaba.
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
import type { Message, OtherUser } from '@/app/[locale]/(app)/chat/[id]/_components/conversation'
import { SalaConversationHeader } from './SalaConversationHeader'
import { SalaComposer } from './SalaComposer'
import { SalaMessageList } from './SalaMessageList'
import { useSalaSend } from './useSalaSend'
import { useSalaMessages } from './useSalaMessages'
import { useSalaRealtime } from './useSalaRealtime'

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
    hasMore,
    loadingOlder,
    olderError,
    older,
    logRef,
    loadMessages,
    loadOlder,
  } = useSalaMessages({ conversationId, scrollToBottom, markConversationRead })

  // Avisos para la región de estado (C6) y mensajes del otro sin ver ([Q6]).
  const [notice, setNotice] = useState<{ text: string; seq: number } | null>(null)
  const say = useCallback((text: string) => setNotice((prev) => ({ text, seq: (prev?.seq ?? 0) + 1 })), [])
  const [unseen, setUnseen] = useState<{ count: number; firstId: string } | null>(null)
  const unseenRef = useRef(unseen)
  unseenRef.current = unseen

  const onArrived = useCallback(
    (arrived: Message[], follow: boolean) => {
      if (follow) {
        const [first] = arrived
        say(
          arrived.length === 1 && otherUser
            ? t('sala.incoming', { username: otherUser.username, content: first.content })
            : t('sala.newMessages', { count: arrived.length })
        )
        return
      }
      const prev = unseenRef.current
      const next = { count: (prev?.count ?? 0) + arrived.length, firstId: prev?.firstId ?? arrived[0].id }
      unseenRef.current = next
      setUnseen(next)
      say(t('sala.newMessages', { count: next.count }))
    },
    [otherUser, say, t]
  )

  const onRemoved = useCallback(
    (id: string) => {
      // Si el foco estaba en el que se va, al siguiente o al campo de escribir.
      const item = logRef.current?.querySelector<HTMLElement>(`[data-sala-message="${CSS.escape(id)}"]`)
      if (item && item.contains(document.activeElement)) {
        const items = Array.from(logRef.current?.querySelectorAll<HTMLElement>('[data-sala-message]') ?? [])
        const next = items[items.indexOf(item) + 1]
        ;(next ?? composerRef.current?.querySelector<HTMLElement>('textarea, input'))?.focus()
      }
      setUnseen((prev) => (prev && prev.firstId === id ? null : prev))
      say(t('sala.messageRemoved'))
    },
    [logRef, say, t]
  )

  const { connection } = useSalaRealtime({
    conversationId,
    currentUserId,
    otherUser,
    messages,
    ready: !loading && !loadError,
    setMessages,
    onArrived,
    onRemoved,
    isNearBottom,
    scrollToBottom,
    markConversationRead,
  })

  const onCannotMessage = useCallback(() => setCanSend(false), [])
  const onFailed = useCallback(() => say(t('sala.notSentAnnounce')), [say, t])
  const { text, setText, pending, send, retry, discard } = useSalaSend({
    conversationId,
    currentUserId,
    messages,
    setMessages,
    scrollToBottom,
    onCannotMessage,
    onFailed,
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
          notice={notice}
          unseen={unseen}
          onSeen={() => setUnseen(null)}
        />

        {connection === 'lost' ? (
          <div className="px-4 pb-2" data-sala-chat-connection="lost">
            <SalaNotice tone="warning" live="polite">
              {t('sala.connectionLost')}
            </SalaNotice>
          </div>
        ) : null}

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
