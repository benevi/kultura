'use client'

import { useTranslations } from 'next-intl'
import { Link, usePathname } from '@/i18n/navigation'
import { cn } from '@/lib/utils/index'
import { IconBell } from '@/components/icons'
import {
  isNavActive,
  HEADER_ICON_BOX,
  HEADER_ICON_CURRENT,
  CountBadge,
  SALA_HEADER_ICON_BOX,
  SALA_HEADER_ICON_CURRENT,
  SalaCountBadge,
} from '@/components/layout/nav-shared'

/**
 * Campana de la cabecera. Es cliente para leer la ruta con `usePathname`: el
 * layout no se vuelve a pintar al navegar, así que un `aria-current` calculado
 * en el servidor se quedaba con la página de entrada (ACC-7).
 *
 * Por lo mismo, el número llega del layout y no cambia al abrir Avisos
 * (fase 8.5 Av0a): en `/notifications` todo queda leído, así que no se cuenta
 * nada; la lista pide además un `refresh` para que el número sea el de verdad
 * al salir.
 */
export function NotificationsBell({ unreadCount, skin }: { unreadCount: number; skin?: 'sala' }) {
  const sala = skin === 'sala'
  const t = useTranslations('nav')
  const pathname = usePathname()
  const current = isNavActive(pathname, '/notifications')
  const count = current ? 0 : unreadCount

  return (
    <Link
      href="/notifications"
      // A19: con más de 99 el globo dice «99+»; el nombre dice lo mismo
      // («más de 99») para que el control por voz y el lector coincidan.
      aria-label={count > 99 ? t('notificationsLabelMany') : t('notificationsLabel', { count })}
      aria-current={current ? 'page' : undefined}
      className={sala ? cn(SALA_HEADER_ICON_BOX, current && SALA_HEADER_ICON_CURRENT) : cn(HEADER_ICON_BOX, current && HEADER_ICON_CURRENT)}
    >
      <IconBell className="w-5 h-5" />
      {sala ? <SalaCountBadge count={count} /> : <CountBadge count={count} />}
    </Link>
  )
}
