'use client'

// ============================================================
// KULTURA — Una fila de Avisos en «Sala» (fase 8.5 Av2)
// - `li` sobre el panel, sin líneas ni radio, como `SalaPersonRow`: avatar
//   decorativo; primera línea «@lucia_lee te recomendó · 16:05» en pequeño,
//   con `<time dateTime>` (la fecha entera en `title` y para el lector, A15);
//   segunda, el objeto como `SalaLink` (fuera los enlaces de 44 px en línea
//   que desbordaban a 320, A9). El mensaje de la recomendación, entero (A10).
// - Sin leer, sin depender del color (A18): barra de tinta de 4 px a la
//   izquierda y «Nuevo» al principio de lo que se lee.
// - `lang` en títulos, nombres de lista o grupo y mensajes que lo dicen (A16).
// - Portada pequeña y decorativa solo en recomendaciones (Q5).
// ============================================================

import { useLocale, useTranslations } from 'next-intl'
import type { AppNotification, GroupInviteState } from '@/lib/social/notifications'
import { Avatar } from '@/components/ui/Avatar'
import { SalaLink } from '@/components/sala/SalaLink'
import { SalaPoster } from '@/components/sala/SalaPoster'
import { cn } from '@/lib/utils/index'
import type { MediaType } from '@/types/media'
import { SLOT, aroundSlot, notificationPhrase, notificationTime } from './notification-phrase'
import { SalaInviteActions } from './SalaInviteActions'

const MEDIA_TYPES = new Set(['movie', 'tv', 'anime', 'book', 'comic', 'manga', 'game'])

export function SalaNotificationRow({
  notif,
  groupInvites,
  unread,
  now,
  dayInHeading,
}: {
  notif: AppNotification
  groupInvites?: GroupInviteState
  /** ¿Estaba sin leer al abrir Avisos? (Av0a) */
  unread: boolean
  /** «Ahora» del servidor (ISO). */
  now: string
  /** ¿El `h2` del grupo ya dice el día? */
  dayInHeading: boolean
}) {
  const t = useTranslations('notifications')
  const locale = useLocale()
  const phrase = notificationPhrase(notif, groupInvites)
  if (!phrase) return null

  const when = notificationTime(notif.createdAt, locale, new Date(now), dayInHeading)
  const username = phrase.username
  const initials = notif.person?.avatarInitials ?? (username ? username.slice(0, 2).toUpperCase() : '?')
  const { object, message, invite, poster } = phrase
  const quote = aroundSlot(t('sala.quote', { message: SLOT }))

  return (
    <li
      data-sala-notification={notif.id}
      data-unread={unread ? '' : undefined}
      className={cn(
        'relative flex gap-3 bg-sala-panel py-3 pl-4 pr-4',
        unread &&
          'before:absolute before:inset-y-0 before:left-0 before:w-1 before:bg-sala-ink forced-colors:before:bg-[CanvasText]'
      )}
    >
      <span aria-hidden="true" className="shrink-0 pt-0.5">
        <Avatar
          initials={initials}
          color={notif.person?.avatarColor ?? undefined}
          icon={notif.person?.avatarIcon ?? undefined}
          size="sm"
        />
      </span>
      <div className="min-w-0 flex-1 [overflow-wrap:anywhere]">
        <p className="sala-type-small text-sala-ink-secondary">
          {unread ? <span className="sr-only">{t('sala.new')}. </span> : null}
          {username ? (
            <SalaLink href={`/profile/${username}`} className="font-semibold text-sala-ink">
              @{username}
            </SalaLink>
          ) : (
            t('sala.someone')
          )}{' '}
          {t(phrase.verb)}
          <span aria-hidden="true"> · </span>
          {/* Zona y «ahora» fijos del servidor; aun así, la ICU de cada navegador
              puede escribir la fecha larga con otro espacio o conector. */}
          <time dateTime={notif.createdAt} title={when.full} suppressHydrationWarning>
            <span aria-hidden="true" suppressHydrationWarning>
              {when.short}
            </span>
            <span className="sr-only" suppressHydrationWarning>
              , {when.full}
            </span>
          </time>
        </p>
        {object ? (
          <p className="mt-0.5 sala-type-text font-semibold">
            {object.href ? (
              <SalaLink href={object.href} lang={object.lang ?? undefined}>
                {object.text}
              </SalaLink>
            ) : (
              <span lang={object.lang ?? undefined}>{object.text}</span>
            )}
          </p>
        ) : null}
        {message ? (
          <p className="mt-1 sala-type-small text-sala-ink">
            {quote[0]}
            <span lang={message.lang ?? undefined}>{message.text}</span>
            {quote[1]}
          </p>
        ) : null}
        {invite ? (
          <SalaInviteActions
            invitationId={invite.invitationId}
            group={invite.group}
            groupHref={invite.groupHref}
            pending={invite.pending}
          />
        ) : null}
      </div>
      {poster ? (
        <div aria-hidden="true" className="w-10 shrink-0">
          <SalaPoster
            src={poster.src}
            alt=""
            title={poster.title}
            format={poster.format && MEDIA_TYPES.has(poster.format) ? (poster.format as MediaType) : undefined}
            sizes="40px"
            fallback="plain"
          />
        </div>
      ) : null}
    </li>
  )
}
