'use client'

// ============================================================
// KULTURA — /chat en «Sala» (fase 8.5 C1, bandera SALA_CHAT)
// La lista de conversaciones, cargada en el servidor (C21: sin «...» ni una
// segunda espera tras el esqueleto).
//
// - `h1` «Mensajes» y, en la cabecera, «Nueva conversación».
// - Una lista con nombre (`ul` con `aria-labelledby` de su `h2`), de la más
//   reciente a la más antigua. Cada fila: el avatar (decorativo), el
//   «@nombre» como **único** enlace (a la conversación; C15: antes el enlace
//   juntaba iniciales, nombre, fecha y mensaje), la fecha en `<time>`, el
//   último mensaje («Tú: …» si es tuyo) y «Sin leer» en texto con su icono
//   (antes solo negrita y un punto verde: 1.4.1). Un nombre largo se parte y
//   la fecha baja de línea (C16).
// - Vacío: `SalaBlockState` con «Nueva conversación» dentro.
// - Error al leer las conversaciones: `SalaNotice` con «Reintentar»
//   (`router.refresh`). Ya está en la página al llegar: sin papel (`live`).
// - «Nueva conversación» abre `SalaNewConversationDialog` (se descarga al
//   pulsar). Si no se pudieron leer los amigos, lo dice ahí (C21: antes la
//   página entera fallaba).
//
// - En vivo (fase 8.5 C6, C26): cuando llega un mensaje ajeno, la lista se
//   vuelve a leer en el servidor (`router.refresh`): la fila sube y dice
//   «Sin leer» sin recargar. El aviso sale del canal del globo de no leídos.
//
// Solo se carga con `next/dynamic` (`SalaChatLazy`): con la bandera apagada
// Mensajes no descarga su código ni sus hojas.
// ============================================================

import '@/styles/sala/tokens.css'
import '@/styles/sala/fonts.css'

import { useEffect, useId, useMemo, useState } from 'react'
import dynamic from 'next/dynamic'
import { useLocale, useTranslations } from 'next-intl'
import { useRouter } from '@/i18n/navigation'
import { cn } from '@/lib/utils/index'
import { useUnreadChat } from '@/components/layout/UnreadChatProvider'
import { Avatar } from '@/components/ui/Avatar'
import { SalaBlockState } from '@/components/sala/SalaBlockState'
import { SalaButton } from '@/components/sala/SalaButton'
import { SalaLink } from '@/components/sala/SalaLink'
import { SalaNotice } from '@/components/sala/SalaNotice'
import { SalaStatusIcon } from '@/components/sala/SalaStatusIcon'
import type { ConversationSummary } from '@/lib/chat/service'
import type { SalaChatFriend } from './SalaNewConversationDialog'
import { dateLocale } from '@/lib/utils/date-locale'

export type { SalaChatFriend }

// Se descarga al pulsar «Nueva conversación».
const SalaNewConversationDialog = dynamic(
  () => import('./SalaNewConversationDialog').then((m) => m.SalaNewConversationDialog),
  { ssr: false }
)

export interface SalaChatProps {
  /** Mis conversaciones, la más reciente primero; `null` si no se pudieron leer. */
  conversations: ConversationSummary[] | null
  /** Mis amigos, para «Nueva conversación»; `null` si no se pudieron leer. */
  friends: SalaChatFriend[] | null
}

const DAY = 24 * 60 * 60 * 1000

/**
 * «hace 3 minutos», «hace 2 horas», «ayer», «hace 4 días» y, desde una
 * semana, la fecha («12 oct»; con el año si no es el actual). En el
 * servidor y en el navegador puede salir distinto (otra hora u otra zona):
 * el `<time>` lleva `suppressHydrationWarning`, como el muro de Grupos.
 */
export function conversationDate(iso: string, locale: string, now = Date.now()): string {
  const date = new Date(iso)
  const diff = Math.max(0, now - date.getTime())
  const rtf = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' })
  const mins = Math.floor(diff / 60_000)
  if (mins < 60) return rtf.format(-mins, 'minute')
  const hours = Math.floor(mins / 60)
  if (hours < 24) return rtf.format(-hours, 'hour')
  const days = Math.floor(diff / DAY)
  if (days < 7) return rtf.format(-days, 'day')
  const sameYear = date.getFullYear() === new Date(now).getFullYear()
  return new Intl.DateTimeFormat(dateLocale(locale), {
    day: 'numeric',
    month: 'short',
    ...(sameYear ? {} : { year: 'numeric' }),
  }).format(date)
}

export function SalaChat({ conversations, friends }: SalaChatProps) {
  const t = useTranslations('chat')
  const te = useTranslations('errors')
  const locale = useLocale()
  const router = useRouter()
  const listId = useId()
  const [creating, setCreating] = useState(false)
  const { subscribeIncoming } = useUnreadChat()
  // C26: un mensaje nuevo reordena y marca la lista sin recargar.
  useEffect(() => subscribeIncoming(() => router.refresh()), [subscribeIncoming, router])
  // Con quién ya tengo conversación: el diálogo ofrece «Ver conversación».
  // Si el otro salió no cuenta (no se sabe quién es): «Escribir» la reabre.
  const existing = useMemo(() => {
    const byFriend: Record<string, string> = {}
    for (const c of conversations ?? []) if (c.otherUser) byFriend[c.otherUser.id] = c.id
    return byFriend
  }, [conversations])

  const nueva = (
    <SalaButton variant="primary" onClick={() => setCreating(true)} data-sala-chat-new="">
      {t('startChat')}
    </SalaButton>
  )
  const empty = conversations !== null && conversations.length === 0

  return (
    <main data-sala-chat="" className="page-grid [&>*]:max-w-3xl py-6 md:py-8 font-sala-text text-sala-ink">
      <header className="mb-6 flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
        <h1 className="sala-type-heading [overflow-wrap:anywhere]">{t('title')}</h1>
        {empty ? null : nueva}
      </header>

      <section aria-labelledby={listId} data-sala-chat-list="">
        <h2 id={listId} className="sr-only">
          {t('sala.listTitle')}
        </h2>
        {conversations === null ? (
          <SalaNotice
            tone="error"
            live="off"
            action={
              <SalaButton variant="secondary" onClick={() => router.refresh()}>
                {te('tryAgain')}
              </SalaButton>
            }
          >
            {t('sala.loadError')}
          </SalaNotice>
        ) : empty ? (
          <SalaBlockState headingLevel={3} title={t('sala.emptyTitle')} description={t('sala.emptyHint')} action={nueva} />
        ) : (
          <ul role="list" aria-labelledby={listId} className="flex list-none flex-col gap-1">
            {conversations.map((c) => (
              <li
                key={c.id}
                data-sala-conversation=""
                data-unread={c.unread ? '' : undefined}
                className="flex min-h-sala-target items-start gap-3 bg-sala-panel px-4 py-3"
              >
                <span aria-hidden="true" className="mt-0.5 shrink-0">
                  <Avatar
                    initials={c.otherUser?.avatar_initials ?? ''}
                    color={c.otherUser?.avatar_color}
                    size="sm"
                  />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                    <p className="min-w-0 sala-type-text font-semibold [overflow-wrap:anywhere]">
                      <SalaLink href={`/chat/${c.id}`}>
                        {c.otherUser ? `@${c.otherUser.username}` : t('sala.otherLeft')}
                      </SalaLink>
                    </p>
                    {c.lastMessageAt ? (
                      <time
                        dateTime={c.lastMessageAt}
                        suppressHydrationWarning
                        className="shrink-0 sala-type-small text-sala-ink-secondary"
                      >
                        {conversationDate(c.lastMessageAt, locale)}
                      </time>
                    ) : null}
                  </div>
                  <p
                    className={cn(
                      'line-clamp-2 sala-type-small [overflow-wrap:anywhere]',
                      c.unread ? 'text-sala-ink' : 'text-sala-ink-secondary'
                    )}
                  >
                    {c.lastMessage
                      ? c.lastMessage.isMine
                        ? t('sala.mine', { content: c.lastMessage.content })
                        : c.lastMessage.content
                      : t('sala.noMessages')}
                  </p>
                  {c.unread ? (
                    <p className="mt-1 flex items-center gap-1.5 sala-type-small font-semibold text-sala-ink">
                      <SalaStatusIcon tone="info" className="h-4 w-4" />
                      {t('sala.unread')}
                    </p>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {creating ? (
        <SalaNewConversationDialog friends={friends} existing={existing} onClose={() => setCreating(false)} />
      ) : null}
    </main>
  )
}
