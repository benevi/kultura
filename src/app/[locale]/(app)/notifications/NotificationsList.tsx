'use client'

import { useEffect, useRef, useState } from 'react'
import { useTranslations, useLocale } from 'next-intl'
import { Link, useRouter } from '@/i18n/navigation'
import { IconSparkles, IconLists, IconUserPlus, IconGroups, IconBell } from '@/components/icons'
import { KButton } from '@/components/ui/KButton'
import type { AppNotification, GroupInviteState } from '@/lib/social/notifications'
import { FOCUS_RING as FOCUS } from '@/components/layout/nav-shared'
import { respondToGroupInvitation } from '@/lib/groups/client'
import { ApiError } from '@/lib/api/client'

interface Props {
  notifications: AppNotification[]
  /**
   * G0a: invitaciones a grupo aún abiertas y grupos que se pueden abrir, del
   * servidor. Sin él (o con `pendingIds: null`), los botones salen en toda
   * invitación y la API dice después si ya se respondió.
   */
  groupInvites?: GroupInviteState
}

function relativeDate(iso: string, locale: string): string {
  const diff = Date.now() - new Date(iso).getTime()
  const rtf = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' })
  const mins = Math.floor(diff / 60_000)
  if (mins < 60) return rtf.format(-mins, 'minute')
  const hours = Math.floor(mins / 60)
  if (hours < 24) return rtf.format(-hours, 'hour')
  const days = Math.floor(hours / 24)
  if (days < 30) return rtf.format(-days, 'day')
  const months = Math.floor(days / 30)
  if (months < 12) return rtf.format(-months, 'month')
  return rtf.format(-Math.floor(months / 12), 'year')
}

/**
 * Cómo acabó «Aceptar» o «Rechazar» (fase 8.5 G0a). Los botones desaparecen
 * y el foco va al texto que lo dice (si no, caería al `body`); un fallo que
 * se puede reintentar deja los botones y lo anuncia debajo.
 */
type InviteOutcome =
  | { kind: 'accepted' }
  | { kind: 'rejected' }
  | { kind: 'resolved' }
  | { kind: 'gone' }

function InviteActions({
  invitationId,
  groupName,
  pending,
}: {
  invitationId: string
  groupName?: string
  /** ¿Sigue abierta? Tras responder, el `refresh` la cierra: el resultado se queda. */
  pending: boolean
}) {
  const t = useTranslations('notifications')
  const router = useRouter()
  const [loading, setLoading] = useState(false)
  const [outcome, setOutcome] = useState<InviteOutcome | null>(null)
  const [error, setError] = useState(false)
  const outcomeRef = useRef<HTMLParagraphElement>(null)

  useEffect(() => {
    if (outcome) outcomeRef.current?.focus()
  }, [outcome])

  async function respond(action: 'accept' | 'reject') {
    setLoading(true)
    setError(false)
    try {
      await respondToGroupInvitation(invitationId, action)
      setOutcome({ kind: action === 'accept' ? 'accepted' : 'rejected' })
      router.refresh()
    } catch (err) {
      // Ya respondida (en otra pestaña) o borrada (el dueño la retiró, o un
      // bloqueo): no hay nada que reintentar, se dice y se quitan los botones.
      if (err instanceof ApiError && err.code === 'conflict') setOutcome({ kind: 'resolved' })
      else if (err instanceof ApiError && err.code === 'not_found') setOutcome({ kind: 'gone' })
      else setError(true)
      setLoading(false)
    }
  }

  if (!outcome && !pending) return null

  if (outcome) {
    const named = Boolean(groupName)
    const text =
      outcome.kind === 'accepted'
        ? named ? t('inviteAcceptedNamed', { group: groupName! }) : t('inviteAccepted')
        : outcome.kind === 'rejected'
          ? named ? t('inviteRejectedNamed', { group: groupName! }) : t('inviteRejected')
          : outcome.kind === 'resolved'
            ? t('inviteResolved')
            : t('inviteGone')
    const failed = outcome.kind === 'resolved' || outcome.kind === 'gone'
    return (
      <p
        ref={outcomeRef}
        tabIndex={-1}
        role={failed ? 'alert' : 'status'}
        className={`mt-2 text-sm rounded-2xl outline-none ${FOCUS} ${failed ? 'text-accent-orange' : 'text-text-secondary'}`}
      >
        {text}
      </p>
    )
  }

  return (
    <div className="mt-2">
      <div className="flex flex-wrap gap-2">
        {/* 44 px de alto (MOV-4, ACC-12) y nombre con el grupo: fuera de
            contexto, un lector oiría solo «Aceptar». */}
        <KButton
          type="button"
          size="lg"
          onClick={() => respond('accept')}
          disabled={loading}
          aria-label={groupName ? t('acceptInvite', { group: groupName }) : undefined}
        >
          {t('accept')}
        </KButton>
        <button
          type="button"
          onClick={() => respond('reject')}
          disabled={loading}
          aria-label={groupName ? t('rejectInvite', { group: groupName }) : undefined}
          className={`min-h-11 px-5 text-base font-bold bg-surface-elevated text-text-secondary rounded-full hover:bg-accent-danger/10 hover:text-accent-danger transition-colors disabled:opacity-50 ${FOCUS}`}
        >
          {t('reject')}
        </button>
      </div>
      {error && (
        <p role="alert" className="mt-2 text-sm text-accent-orange">
          {t('inviteActionError')}
        </p>
      )}
    </div>
  )
}

/**
 * Enlaces dentro de la frase de cada aviso. Son `inline-flex` de 44×44 como
 * mínimo (ACC-12): la línea que los contiene crece hasta 44 px, así que la
 * zona táctil es real y no se solapa con las líneas vecinas (un relleno en
 * línea sí lo hacía). `align-middle` mantiene el texto alineado con la frase.
 */
const INLINE_LINK = `inline-flex items-center justify-center min-h-11 min-w-11 align-middle font-semibold rounded-2xl hover:text-accent-info transition-colors ${FOCUS}`

/** Color del icono por tipo: acentos decorativos de la paleta F0 (tokens). */
const TYPE_ACCENT: Record<string, { fg: string }> = {
  recommendation: { fg: 'text-accent-blue' },
  list_invite: { fg: 'text-accent-lime' },
  group_invite: { fg: 'text-accent-orange' },
  invite_accepted: { fg: 'text-accent-purple' },
  friend_request: { fg: 'text-accent-purple' },
}

/** La fila de hoy (también dentro de los grupos de «Sala» hasta Av2). */
export function NotificationItem({
  notif,
  groupInvites,
  unread,
}: {
  notif: AppNotification
  groupInvites?: GroupInviteState
  /** ¿Estaba sin leer al abrir Avisos? Lo decide la lista, no `readAt` (Av0a). */
  unread: boolean
}) {
  const t = useTranslations('notifications')
  const locale = useLocale()
  const p = notif.payload
  const accent = TYPE_ACCENT[notif.type] ?? TYPE_ACCENT.friend_request

  let content: React.ReactNode = null

  if (notif.type === 'recommendation') {
    const fromUsername = p.fromUsername as string | undefined
    const mediaTitle = p.mediaTitle as string | undefined
    const mediaId = p.mediaId as string | undefined
    const message = p.message as string | undefined
    const mediaType = mediaId?.split('_')[0] ?? null
    const mediaExternalId = mediaId?.split('_').slice(1).join('_') ?? null
    content = (
      <div className="flex-1 min-w-0">
        <p className="text-sm text-text-primary [overflow-wrap:anywhere]">
          {fromUsername ? (
            <Link href={`/profile/${fromUsername}`} className={INLINE_LINK}>
              {fromUsername}
            </Link>
          ) : null}
          {' '}{t('recommendedYou')}{' '}
          {mediaType && mediaExternalId && mediaTitle ? (
            <Link href={`/media/${mediaType}/${mediaExternalId}`} className={INLINE_LINK}>
              {mediaTitle}
            </Link>
          ) : (mediaTitle ?? null)}
        </p>
        {message && (
          // A10: entero, sin `truncate`: a 320 px o con zoom se cortaba (1.4.10).
          <p className="text-xs text-text-tertiary mt-0.5 [overflow-wrap:anywhere]">&ldquo;{message}&rdquo;</p>
        )}
      </div>
    )
  } else if (notif.type === 'list_invite') {
    const fromUsername = p.fromUsername as string | undefined
    const listName = p.listName as string | undefined
    const listId = p.listId as string | undefined
    content = (
      <div className="flex-1 min-w-0">
        <p className="text-sm text-text-primary [overflow-wrap:anywhere]">
          {fromUsername ? (
            <Link href={`/profile/${fromUsername}`} className={INLINE_LINK}>
              {fromUsername}
            </Link>
          ) : null}
          {' '}{t('invitedYou')}{' '}
          {listId && listName ? (
            <Link href={`/lists/${listId}`} className={INLINE_LINK}>
              {listName}
            </Link>
          ) : (listName ?? null)}
        </p>
      </div>
    )
  } else if (notif.type === 'group_invite') {
    const fromUsername = p.fromUsername as string | undefined
    const groupName = p.groupName as string | undefined
    const groupId = p.groupId as string | undefined
    const invitationId = p.invitationId as string | undefined
    // G0a: leído no es respondido (abrir Avisos lo marca todo como leído).
    const pendingIds = groupInvites?.pendingIds ?? null
    const invitePending = Boolean(invitationId) && (pendingIds === null || pendingIds.includes(invitationId!))
    // Un privado no se puede abrir antes de aceptar: sin enlace, no a un 404.
    const groupReadable = !groupInvites || (groupId ? groupInvites.readableGroupIds.includes(groupId) : false)
    content = (
      <div className="flex-1 min-w-0">
        <p className="text-sm text-text-primary [overflow-wrap:anywhere]">
          {fromUsername ? (
            <Link href={`/profile/${fromUsername}`} className={INLINE_LINK}>
              {fromUsername}
            </Link>
          ) : null}
          {' '}{t('groupInvite')}{' '}
          {groupId && groupName && groupReadable ? (
            <Link href={`/groups/${groupId}`} className={INLINE_LINK}>
              {groupName}
            </Link>
          ) : (groupName ?? null)}
        </p>
        {invitationId && <InviteActions invitationId={invitationId} groupName={groupName} pending={invitePending} />}
      </div>
    )
  } else if (notif.type === 'invite_accepted') {
    // Saneamiento 3.4: alguien entró con tu enlace (F-17).
    const fromUsername = p.fromUsername as string | undefined
    content = (
      <div className="flex-1 min-w-0">
        <p className="text-sm text-text-primary [overflow-wrap:anywhere]">
          {fromUsername ? (
            <Link href={`/profile/${fromUsername}`} className={INLINE_LINK}>
              {fromUsername}
            </Link>
          ) : null}
          {' '}{t('joinedWithInvite')}
        </p>
      </div>
    )
  }


  // Artboard: filas SUELTAS (gap 10, radio 18), fondo --surface si NO está
  // leída y transparente si lo está, punto pink de 8px a la derecha. Antes era
  // una tarjeta única con divide-y y el "no leída" en tinte verde.
  return (
    <li
      className={`flex items-center gap-4 rounded-2xl px-5 py-4 ${unread ? 'bg-surface-default' : 'bg-transparent'}`}
    >
      <div
        className={`flex-shrink-0 w-[42px] h-[42px] rounded-2xl bg-surface-elevated flex items-center justify-center ${accent.fg}`}
      >
        {notif.type === 'recommendation' ? (
          <IconSparkles className="w-5 h-5" />
        ) : notif.type === 'list_invite' ? (
          <IconLists className="w-5 h-5" />
        ) : notif.type === 'group_invite' ? (
          <IconGroups className="w-5 h-5" />
        ) : (
          <IconUserPlus className="w-5 h-5" />
        )}
      </div>
      {content}
      {/* La fecha exacta va en `dateTime`: «hace 3 días» solo es lo que se lee. */}
      {/* «hace 59 minutos» en el servidor puede ser «hace 1 hora» al hidratar. */}
      <time dateTime={notif.createdAt} suppressHydrationWarning className="text-xs text-text-tertiary flex-shrink-0 whitespace-nowrap">
        {relativeDate(notif.createdAt, locale)}
      </time>
      {unread && (
        <span className="flex-shrink-0 w-2 h-2 rounded-full bg-accent-pink">
          <span className="sr-only">{t('unread')}</span>
        </span>
      )}
    </li>
  )
}

/**
 * Av0a: lo que estaba sin leer al abrir. La página lo marca leído al cargar
 * y el `refresh` de abajo trae `readAt` puesto: sin guardarlo, el punto de
 * «sin leer» desaparecía al instante. Lo comparten la lista de hoy y la de
 * «Sala» (Av1).
 */
export function useUnreadAtOpen(notifications: AppNotification[]): (n: AppNotification) => boolean {
  const router = useRouter()
  const [unreadAtOpen] = useState(() => new Set(notifications.filter((n) => !n.readAt).map((n) => n.id)))

  // El layout no se vuelve a pintar al navegar: la campana seguía con el
  // número de antes hasta recargar. Un `refresh` (solo si había algo sin
  // leer) se lo pide al servidor, que ya lo tiene marcado. Una sola vez.
  const refreshed = useRef(false)
  useEffect(() => {
    if (refreshed.current || unreadAtOpen.size === 0) return
    refreshed.current = true
    router.refresh()
  }, [unreadAtOpen, router])

  return (n) => unreadAtOpen.has(n.id) || !n.readAt
}

export function NotificationsList({ notifications, groupInvites }: Props) {
  const t = useTranslations('notifications')
  const isUnread = useUnreadAtOpen(notifications)

  if (notifications.length === 0) {
    return (
      <div className="bg-surface-default rounded-2xl p-10 text-center flex flex-col items-center gap-3 max-w-[720px]">
        <IconBell className="w-8 h-8 text-text-tertiary" />
        <p className="font-bold text-text-primary">{t('noNotifications')}</p>
        <p className="text-sm text-text-tertiary">{t('noNotificationsHint')}</p>
      </div>
    )
  }

  return (
    <ul className="flex flex-col gap-2.5 max-w-[720px]">
      {notifications.map((n) => (
        <NotificationItem key={n.id} notif={n} groupInvites={groupInvites} unread={isUnread(n)} />
      ))}
    </ul>
  )
}
