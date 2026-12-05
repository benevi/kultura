'use client'

// ============================================================
// KULTURA — La lista de Avisos en «Sala» (fase 8.5 Av1, bandera SALA_AVISOS)
// - Arriba «Nuevos (N)»: lo que estaba sin leer al abrir (A18 empieza aquí);
//   después un grupo por día («Hoy», «Ayer» o la fecha), del más reciente al
//   más antiguo. Cada grupo, un `h2` y una lista que lo lleva de nombre (A11).
// - El día es el de Madrid (`CALENDAR_TIME_ZONE`) y «ahora» llega del
//   servidor: la lista se pinta allí y en el navegador, y con la zona o el
//   reloj de cada uno un aviso cambiaría de grupo al hidratar.
// - Vacío: `SalaBlockState` con `h2` y la salida a Amigos.
// - Las filas, `SalaNotificationRow` (Av2). Un tipo que no se conoce no sale
//   ni cuenta en «Nuevos» (A21).
// ============================================================

import { useTranslations, useLocale } from 'next-intl'
import type { AppNotification, GroupInviteState } from '@/lib/social/notifications'
import { useUnreadAtOpen } from '@/app/[locale]/(app)/notifications/NotificationsList'
import { SalaBlockState } from '@/components/sala/SalaBlockState'
import { SalaLink } from '@/components/sala/SalaLink'
import { groupItemsByDay } from '@/components/chat/sala/messages-by-day'
import { CALENDAR_TIME_ZONE } from '@/lib/calendar/types'
import { SalaNotificationRow } from './SalaNotificationRow'
import { notificationPhrase } from './notification-phrase'

interface Props {
  notifications: AppNotification[]
  groupInvites?: GroupInviteState
  /** «Ahora» del servidor (ISO), para que los grupos sean los mismos al hidratar. */
  now: string
}

/** Un grupo: su `h2` y la lista que nombra (A11). Sin `section` con nombre: no hace falta una región por día. */
function SalaAvisosGroup({
  id,
  title,
  items,
  groupInvites,
  isUnread,
  now,
  dayInHeading,
}: {
  id: string
  title: string
  items: AppNotification[]
  groupInvites?: GroupInviteState
  isUnread: (n: AppNotification) => boolean
  now: string
  dayInHeading: boolean
}) {
  return (
    <div data-sala-notifications-group={id}>
      <h2 id={id} className="mb-3 sala-type-label [overflow-wrap:anywhere]">
        {title}
      </h2>
      <ul role="list" aria-labelledby={id} className="flex list-none flex-col gap-0.5">
        {items.map((n) => (
          <SalaNotificationRow
            key={n.id}
            notif={n}
            groupInvites={groupInvites}
            unread={isUnread(n)}
            now={now}
            dayInHeading={dayInHeading}
          />
        ))}
      </ul>
    </div>
  )
}

export function SalaNotificationsList({ notifications, groupInvites, now }: Props) {
  const t = useTranslations('notifications')
  const tChat = useTranslations('chat')
  const locale = useLocale()
  const isUnread = useUnreadAtOpen(notifications)
  const shown = notifications.filter((n) => notificationPhrase(n, groupInvites) !== null)

  if (shown.length === 0) {
    return (
      <SalaBlockState
        title={t('noNotifications')}
        description={t('noNotificationsHint')}
        action={
          <SalaLink variant="standalone" href="/friends">
            {tChat('sala.goToFriends')}
          </SalaLink>
        }
      />
    )
  }

  const fresh = shown.filter(isUnread)
  const days = groupItemsByDay(
    shown.filter((n) => !isUnread(n)),
    { locale, now: new Date(now), timeZone: CALENDAR_TIME_ZONE, dateOf: (n) => n.createdAt },
  )
  return (
    <div data-sala-notifications-list="" className="flex flex-col gap-10">
      {fresh.length > 0 ? (
        <SalaAvisosGroup
          id="avisos-nuevos"
          title={t('salaNew', { count: fresh.length })}
          items={fresh}
          groupInvites={groupInvites}
          isUnread={isUnread}
          now={now}
          dayInHeading={false}
        />
      ) : null}
      {days.map((g) => (
        <SalaAvisosGroup
          key={g.key}
          id={`avisos-${g.key}`}
          title={g.relative === 'today' ? tChat('sala.today') : g.relative === 'yesterday' ? tChat('sala.yesterday') : g.date}
          items={g.messages}
          groupInvites={groupInvites}
          isUnread={isUnread}
          now={now}
          dayInHeading
        />
      ))}
    </div>
  )
}
