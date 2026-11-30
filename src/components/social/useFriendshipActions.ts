'use client'

// ============================================================
// KULTURA — Acciones de amistad y bloqueo sobre otra persona (fase 8.5 AM3)
// La lógica que comparten el perfil en «Sala» (`SalaProfileSocial`) y los
// resultados de la búsqueda de Amigos (`SalaFriendSearchResult`). Sale de
// `SalaProfileSocial` (P2) sin cambiar lo que hace:
//
// - `run(action)` llama a la API y, si sale bien, dice el estado nuevo con
//   `onChange` (el estado lo guarda quien usa el hook: el perfil, en su
//   `useState`; Amigos, en sus listas) y anuncia el resultado.
// - `busy`: la acción en curso. `failed`: el error de una acción sin diálogo,
//   que se pinta sin «Reintentar» (AM3/AM4: el botón de la acción sigue ahí y
//   el texto remite a él, «Reintenta con «Añadir amigo».») y se queda hasta
//   que algo sale bien. `dialogError`: el de «Dejar de ser amigos» y
//   «Bloquear», que se pintan dentro de su diálogo.
// - `onSuccess(action)`: para mover el foco tras la acción.
// ============================================================

import { useState } from 'react'
import { useTranslations } from 'next-intl'
import {
  blockUser,
  removeFriend,
  respondToFriendRequest,
  sendFriendRequest,
  unblockUser,
} from '@/lib/social/actions'
import type { FriendshipStatusResult } from '@/lib/social/friends'
import { offerPushInContext } from '@/lib/push/offer'
import { createLogger } from '@/lib/logger'

const log = createLogger('useFriendshipActions')

export type FriendshipAction = 'send' | 'accept' | 'decline' | 'cancel' | 'unfriend' | 'block' | 'unblock'

export interface FriendshipRelation {
  status: FriendshipStatusResult
  /** Id de la amistad (aceptar, rechazar, cancelar o quitar). */
  friendshipId?: string
}

export interface UseFriendshipActionsOptions {
  targetUserId: string
  relation: FriendshipRelation
  /** El estado nuevo tras una acción que salió bien. */
  onChange: (next: FriendshipRelation, action: FriendshipAction) => void
  /** Bloquear o desbloquear salió bien. */
  onBlockChange?: (blocked: boolean) => void
  /** Tras cualquier acción que salió bien (para mover el foco). */
  onSuccess?: (action: FriendshipAction) => void
}

export function useFriendshipActions({
  targetUserId,
  relation,
  onChange,
  onBlockChange,
  onSuccess,
}: UseFriendshipActionsOptions) {
  const t = useTranslations('friends')
  const tm = useTranslations('moderation')
  const [busy, setBusy] = useState<FriendshipAction | null>(null)
  const [failed, setFailed] = useState<{ action: FriendshipAction; message: string } | null>(null)
  const [dialogError, setDialogError] = useState<string | null>(null)
  const [announce, setAnnounce] = useState('')

  const ERROR: Record<FriendshipAction, string> = {
    send: t('sala.sendErrorAgain'),
    accept: t('sala.acceptErrorAgain'),
    decline: t('sala.declineErrorAgain'),
    cancel: t('sala.cancelErrorAgain'),
    unfriend: t('unfriendError'),
    block: tm('blockError'),
    unblock: t('sala.unblockErrorAgain'),
  }

  async function run(action: FriendshipAction) {
    const fId = relation.friendshipId
    setBusy(action)
    // El aviso de error se queda hasta que algo sale bien: su «Reintentar»
    // puede tener el foco, y si desapareciera el foco se perdería.
    setDialogError(null)
    try {
      if (action === 'send') {
        const id = await sendFriendRequest(targetUserId)
        onChange({ status: 'pending_sent', friendshipId: id }, action)
        setAnnounce(t('requestSentNotice'))
        offerPushInContext('friends')
      } else if (action === 'accept' && fId) {
        await respondToFriendRequest(fId, 'accept')
        onChange({ status: 'accepted', friendshipId: fId }, action)
        setAnnounce(t('nowFriends'))
        offerPushInContext('friends')
      } else if (action === 'decline' && fId) {
        await respondToFriendRequest(fId, 'decline')
        onChange({ status: 'none' }, action)
        setAnnounce(t('requestDeclined'))
      } else if ((action === 'cancel' || action === 'unfriend') && fId) {
        await removeFriend(fId)
        onChange({ status: 'none' }, action)
        setAnnounce(action === 'cancel' ? t('requestCancelled') : t('unfriended'))
      } else if (action === 'block') {
        await blockUser(targetUserId)
        // Bloquear borra la amistad: al desbloquear se parte de cero.
        onBlockChange?.(true)
        onChange({ status: 'none' }, action)
        setAnnounce(tm('blockedNotice'))
      } else if (action === 'unblock') {
        await unblockUser(targetUserId)
        onBlockChange?.(false)
        setAnnounce(tm('unblockedNotice'))
      }
      setFailed(null)
      onSuccess?.(action)
    } catch (err) {
      log.error('Friendship action failed', { action, err })
      if (action === 'unfriend' || action === 'block') setDialogError(ERROR[action])
      else setFailed({ action, message: ERROR[action] })
    } finally {
      setBusy(null)
    }
  }

  return { run, busy, failed, dialogError, setDialogError, announce }
}
