'use client'

import { useRef, useState } from 'react'
import { useTranslations } from 'next-intl'
import { Link } from '@/i18n/navigation'
import { Avatar } from '@/components/ui/Avatar'
import { KButton } from '@/components/ui/KButton'
import { respondToFriendRequest, removeFriend } from '@/lib/social/actions'
import { createLogger } from '@/lib/logger'
import type { Friendship } from '@/types/user'
import { offerPushInContext } from '@/lib/push/offer'

const log = createLogger('FriendCard')

/** Qué ha pasado con la fila: aceptada, rechazada o amistad quitada. */
export type FriendCardOutcome = 'accepted' | 'declined' | 'removed'

type Busy = 'accept' | 'decline' | 'remove' | null

interface FriendCardProps {
  friendship: Friendship
  /** 'friend' = amistad aceptada, 'pending' = solicitud entrante */
  variant: 'friend' | 'pending'
  /**
   * La acción salió bien y la fila se va. AM0b: dice cuál, para que rechazar
   * no pase a la persona a «Mis amigos» (antes solo llegaba el id).
   */
  onAction: (friendshipId: string, outcome: FriendCardOutcome) => void
}

/**
 * Anillo "story" F0 (avatares circulares con actividad):
 * conic-gradient de 3 colores de la paleta + hueco --bg de 3px. Aquí marca
 * "esto requiere tu atención" sobre el avatar de una solicitud pendiente,
 * no un dato inventado — solo el tratamiento visual del avatar ya real.
 */
function AttentionRing({ children }: { children: React.ReactNode }) {
  return (
    <div
      className="rounded-full p-[3px] flex-shrink-0 bg-[conic-gradient(from_180deg,var(--accent-pink),var(--accent-orange),var(--accent-lime),var(--accent-pink))]"
    >
      <div className="rounded-full p-[3px] bg-surface-base">
        {children}
      </div>
    </div>
  )
}

export function FriendCard({ friendship, variant, onAction }: FriendCardProps) {
  const t = useTranslations('friends')
  // Cada botón con su carga (antes giraban «Aceptar» y «Rechazar» a la vez).
  const [busy, setBusy] = useState<Busy>(null)
  // AM0b: el fallo se ve y se anuncia (antes solo iba al registro).
  const [error, setError] = useState<string | null>(null)
  // Mientras carga, el botón queda deshabilitado y puede perder el foco: si
  // falla, el foco vuelve a él (para «Reintentar» con el mismo botón).
  const buttons = useRef<Partial<Record<Exclude<Busy, null>, HTMLButtonElement | null>>>({})
  const { otherUser } = friendship

  if (!otherUser) return null

  const ERROR: Record<Exclude<Busy, null>, string> = {
    accept: t('acceptError'),
    decline: t('declineError'),
    remove: t('unfriendError'),
  }

  async function run(action: Exclude<Busy, null>) {
    setBusy(action)
    setError(null)
    try {
      if (action === 'accept') await respondToFriendRequest(friendship.id, 'accept')
      else if (action === 'decline') await respondToFriendRequest(friendship.id, 'decline')
      else await removeFriend(friendship.id)
      // La fila desaparece: no se vuelve a tocar su estado.
      onAction(friendship.id, action === 'accept' ? 'accepted' : action === 'decline' ? 'declined' : 'removed')
      if (action === 'accept') offerPushInContext('friends')
    } catch (err) {
      log.error('Friend action failed', { action, err })
      setError(ERROR[action])
      setBusy(null)
      requestAnimationFrame(() => buttons.current[action]?.focus())
    }
  }

  const avatar = <Avatar initials={otherUser.avatarInitials} color={otherUser.avatarColor} size="md" />

  return (
    // Fila suelta del artboard de Amigos: superficie propia, radio 20,
    // padding 16/22 y gap 16 — sin borde ni separadores. El error, debajo.
    <div data-friend-row="" className="flex flex-col gap-2 rounded-bento px-[22px] py-4 bg-surface-default">
      <div className="flex items-center gap-4">
        <Link href={`/profile/${otherUser.username}`}>
          {variant === 'pending' ? <AttentionRing>{avatar}</AttentionRing> : avatar}
        </Link>

        <div className="flex-1 min-w-0">
          <Link
            href={`/profile/${otherUser.username}`}
            className="font-bold hover:opacity-80 transition-opacity block truncate text-text-primary"
          >
            {otherUser.username}
          </Link>
        </div>

        <div className="flex items-center gap-2 flex-shrink-0">
          {variant === 'pending' ? (
            <>
              <KButton
                size="sm"
                variant="primary"
                loading={busy === 'accept'}
                disabled={busy !== null}
                ref={(el) => { buttons.current.accept = el }}
                onClick={() => run('accept')}
              >
                {t('accept')}
              </KButton>
              <KButton
                size="sm"
                variant="secondary"
                loading={busy === 'decline'}
                disabled={busy !== null}
                ref={(el) => { buttons.current.decline = el }}
                onClick={() => run('decline')}
              >
                {t('decline')}
              </KButton>
            </>
          ) : (
            <KButton
              size="sm"
              variant="secondary"
              loading={busy === 'remove'}
              ref={(el) => { buttons.current.remove = el }}
              onClick={() => run('remove')}
              className="hover:opacity-90"
            >
              {t('removeFriend')}
            </KButton>
          )}
        </div>
      </div>
      {/* La región existe desde el principio: así el lector anuncia el error al llegar. */}
      <p role="alert" className="text-sm text-accent-danger empty:hidden">
        {error ?? ''}
      </p>
    </div>
  )
}
