'use client'

// ============================================================
// KULTURA — «Nueva conversación» en «Sala» (fase 8.5 C1, bandera SALA_CHAT)
// Un `SalaDialog` (hoja en el móvil) con «¿A quién quieres escribir?» y tus
// amigos, cada uno en una `SalaPersonRow` con «Escribir» (el nombre
// accesible dice a quién: «Escribir a @lucia_lee»). Al pulsar, abre la
// conversación (o la que ya había) y navega a ella con el router del idioma.
//
// - Sin amigos: `SalaBlockState` con «Ir a Amigos» (antes, un texto suelto
//   sin enlace).
// - Si no se pudieron leer los amigos (C21): `SalaNotice` con «Reintentar»
//   (`router.refresh`), en vez de romper la página.
// - Si falla abrir: el error del diálogo (región `alert` desde que se abre)
//   y el botón vuelve a estar disponible.
//
// C2 lo completa: «Ver conversación» si ya existe, buscador desde 8 amigos,
// error en la fila y foco.
// ============================================================

import { useState } from 'react'
import { useTranslations } from 'next-intl'
import { Link, useRouter } from '@/i18n/navigation'
import { SalaBlockState } from '@/components/sala/SalaBlockState'
import { SalaButton } from '@/components/sala/SalaButton'
import { SalaDialog } from '@/components/sala/SalaDialog'
import { SalaNotice } from '@/components/sala/SalaNotice'
import { SalaPersonRow } from '@/components/sala/SalaPersonRow'
import { ApiError } from '@/lib/api/client'
import { openConversation } from '@/lib/chat/client'
import { CHAT_ERRORS } from '@/lib/chat/errors'
import { createLogger } from '@/lib/logger'

const log = createLogger('SalaNewConversationDialog')

export interface SalaChatFriend {
  id: string
  username: string
  avatarColor: string
  avatarInitials: string
}

export interface SalaNewConversationDialogProps {
  /** Mis amigos; `null` si no se pudieron leer. */
  friends: SalaChatFriend[] | null
  onClose: () => void
}

export function SalaNewConversationDialog({ friends, onClose }: SalaNewConversationDialogProps) {
  const t = useTranslations('chat')
  const tc = useTranslations('common')
  const te = useTranslations('errors')
  const router = useRouter()
  const [opening, setOpening] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  async function write(friend: SalaChatFriend) {
    if (opening) return
    setOpening(friend.id)
    setError(null)
    try {
      const { conversationId } = await openConversation(friend.id)
      router.push(`/chat/${conversationId}`)
    } catch (err) {
      const notFriends = err instanceof ApiError && err.code === 'forbidden' && err.message === CHAT_ERRORS.notFriends
      if (!notFriends) log.error('Open conversation failed', { err })
      setError(t(notFriends ? 'notFriendsError' : 'startError'))
      setOpening(null)
    }
  }

  return (
    <SalaDialog
      open
      onClose={onClose}
      variant="sheet"
      title={t('sala.newTitle')}
      dismissible={!opening}
      error={error}
      closeLabel={tc('close')}
    >
      <div data-sala-chat-new-dialog="">
        {friends === null ? (
          <SalaNotice
            tone="error"
            live="off"
            action={
              <SalaButton variant="secondary" onClick={() => router.refresh()}>
                {te('tryAgain')}
              </SalaButton>
            }
          >
            {t('sala.friendsError')}
          </SalaNotice>
        ) : friends.length === 0 ? (
          <SalaBlockState
            headingLevel={3}
            title={t('sala.noFriends')}
            description={t('sala.noFriendsHint')}
            action={
              <SalaButton asChild variant="primary">
                <Link href="/friends">{t('sala.goToFriends')}</Link>
              </SalaButton>
            }
          />
        ) : (
          <ul role="list" aria-label={t('sala.newTitle')} className="flex list-none flex-col gap-1">
            {friends.map((f) => (
              <SalaPersonRow
                key={f.id}
                data-sala-chat-friend=""
                person={{ username: f.username, avatarInitials: f.avatarInitials, avatarColor: f.avatarColor }}
                actions={
                  <SalaButton
                    variant="secondary"
                    aria-label={t('sala.writeTo', { username: f.username })}
                    onClick={() => void write(f)}
                    loading={opening === f.id}
                    loadingLabel={t('openingConversation')}
                    disabled={opening !== null && opening !== f.id}
                  >
                    {t('sala.write')}
                  </SalaButton>
                }
              />
            ))}
          </ul>
        )}
      </div>
    </SalaDialog>
  )
}
