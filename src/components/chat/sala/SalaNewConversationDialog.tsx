'use client'

// ============================================================
// KULTURA — «Nueva conversación» en «Sala» (fase 8.5 C1–C2, bandera SALA_CHAT)
// Un `SalaDialog` (hoja en el móvil) con «¿A quién quieres escribir?» y tus
// amigos, cada uno en una `SalaPersonRow` (C14: antes, botones sueltos sin
// lista, un «+» que se leía y el foco fuera del panel):
//
// - **Ya hay conversación** con ese amigo: «Ver conversación» (enlace, con
//   nombre accesible «Ver la conversación con @x»): la abre, no crea otra.
// - **No la hay** (o el otro salió): «Escribir» («Escribir a @x»), que la
//   abre (o la reabre, C0b) y navega a ella con el router del idioma.
// - **Buscador** desde 8 amigos: filtra por nombre (sin mayúsculas ni
//   tildes) y anuncia cuántos quedan; si no queda nadie, lo dice.
// - **Error en la fila** (C14): el motivo se queda junto a su botón
//   (`aria-describedby`) y se anuncia; el foco no se mueve y se puede volver
//   a pulsar.
// - **Foco:** al abrir, al buscador o, sin él, a la acción del primer amigo;
//   no al «@nombre» de su perfil (`data-autofocus`, que lee `SalaDialog`);
//   al cerrar vuelve a «Nueva conversación» (lo hace `SalaDialog`).
// - Sin amigos: `SalaBlockState` con «Ir a Amigos». Si no se pudieron leer
//   (C21): `SalaNotice` con «Reintentar» (`router.refresh`).
// ============================================================

import { useId, useMemo, useState } from 'react'
import { useTranslations } from 'next-intl'
import { Link, useRouter } from '@/i18n/navigation'
import { SalaBlockState } from '@/components/sala/SalaBlockState'
import { SalaButton } from '@/components/sala/SalaButton'
import { SalaDialog } from '@/components/sala/SalaDialog'
import { SalaInput } from '@/components/sala/SalaInput'
import { SalaNotice } from '@/components/sala/SalaNotice'
import { SalaPersonRow } from '@/components/sala/SalaPersonRow'
import { ApiError } from '@/lib/api/client'
import { openConversation } from '@/lib/chat/client'
import { CHAT_ERRORS } from '@/lib/chat/errors'
import { createLogger } from '@/lib/logger'

const log = createLogger('SalaNewConversationDialog')

/** Desde cuántos amigos sale el buscador (Q11). */
export const FRIEND_SEARCH_MIN = 8

export interface SalaChatFriend {
  id: string
  username: string
  avatarColor: string
  avatarInitials: string
}

export interface SalaNewConversationDialogProps {
  /** Mis amigos; `null` si no se pudieron leer. */
  friends: SalaChatFriend[] | null
  /** La conversación que ya tengo con cada amigo (id del amigo → id de la conversación). */
  existing?: Record<string, string>
  onClose: () => void
}

/** Para buscar: sin mayúsculas ni tildes («Lucía» encuentra «lucia»). */
function fold(text: string): string {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
}

export function SalaNewConversationDialog({ friends, existing = {}, onClose }: SalaNewConversationDialogProps) {
  const t = useTranslations('chat')
  const tc = useTranslations('common')
  const te = useTranslations('errors')
  const router = useRouter()
  const uid = useId()
  const [query, setQuery] = useState('')
  const [opening, setOpening] = useState<string | null>(null)
  const [rowError, setRowError] = useState<{ id: string; text: string } | null>(null)
  const [alert, setAlert] = useState('')

  const withSearch = (friends?.length ?? 0) >= FRIEND_SEARCH_MIN
  const shown = useMemo(() => {
    if (!friends) return []
    const q = fold(query.trim().replace(/^@/, ''))
    return q ? friends.filter((f) => fold(f.username).includes(q)) : friends
  }, [friends, query])
  const searching = withSearch && query.trim() !== ''

  async function write(friend: SalaChatFriend) {
    if (opening) return
    setOpening(friend.id)
    setRowError(null)
    setAlert('')
    try {
      const { conversationId } = await openConversation(friend.id)
      router.push(`/chat/${conversationId}`)
    } catch (err) {
      const notFriends = err instanceof ApiError && err.code === 'forbidden' && err.message === CHAT_ERRORS.notFriends
      if (!notFriends) log.error('Open conversation failed', { err })
      const text = t(notFriends ? 'sala.notFriendsRow' : 'sala.openError', { username: friend.username })
      setRowError({ id: friend.id, text })
      setAlert(text)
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
      closeLabel={tc('close')}
    >
      <div data-sala-chat-new-dialog="" className="flex flex-col gap-4">
        {/* Lo que pasa, en regiones que existen desde que se abre. */}
        <p role="status" className="sr-only" data-sala-chat-live="">
          {searching ? (shown.length > 0 ? t('sala.searchResults', { count: shown.length }) : t('sala.noMatches', { query: query.trim() })) : ''}
        </p>
        <p role="alert" className="sr-only" data-sala-chat-live="">
          {alert}
        </p>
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
          <>
            {withSearch ? (
              <SalaInput
                type="search"
                label={t('sala.searchFriends')}
                value={query}
                autoComplete="off"
                autoCapitalize="none"
                spellCheck={false}
                maxLength={40}
                onChange={(e) => setQuery(e.target.value)}
                data-sala-chat-search=""
                data-autofocus=""
              />
            ) : null}
            {shown.length === 0 ? (
              <p className="sala-type-text text-sala-ink-secondary [overflow-wrap:anywhere]">
                {t('sala.noMatches', { query: query.trim() })}
              </p>
            ) : (
              <ul role="list" aria-label={t('sala.newTitle')} className="flex list-none flex-col gap-1">
                {shown.map((f, i) => {
                  // Al abrir, el foco va a la acción del primero (sin buscador).
                  const autofocus = !withSearch && i === 0 ? { 'data-autofocus': '' } : {}
                  const conversationId = existing[f.id]
                  const error = rowError?.id === f.id ? rowError.text : null
                  const errorId = `${uid}-${f.id}-error`
                  return (
                    <SalaPersonRow
                      key={f.id}
                      data-sala-chat-friend=""
                      person={{ username: f.username, avatarInitials: f.avatarInitials, avatarColor: f.avatarColor }}
                      actions={
                        conversationId ? (
                          <SalaButton asChild variant="secondary" className="w-full sm:w-auto">
                            <Link
                              href={`/chat/${conversationId}`}
                              {...autofocus}
                              aria-label={t('sala.viewWith', { username: f.username })}
                            >
                              {t('sala.view')}
                            </Link>
                          </SalaButton>
                        ) : (
                          <SalaButton
                            {...autofocus}
                            variant="secondary"
                            aria-label={t('sala.writeTo', { username: f.username })}
                            aria-describedby={error ? errorId : undefined}
                            onClick={() => void write(f)}
                            loading={opening === f.id}
                            loadingLabel={t('openingConversation')}
                            className="w-full sm:w-auto"
                          >
                            {t('sala.write')}
                          </SalaButton>
                        )
                      }
                    >
                      {error ? (
                        <p id={errorId} className="w-full sala-type-small text-sala-danger [overflow-wrap:anywhere]">
                          {error}
                        </p>
                      ) : null}
                    </SalaPersonRow>
                  )
                })}
              </ul>
            )}
          </>
        )}
      </div>
    </SalaDialog>
  )
}
