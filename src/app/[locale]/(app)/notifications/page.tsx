// ============================================================
// KULTURA — /notifications, «Avisos» (Server Component)
// Lista de avisos del usuario. Marca todos como leídos al cargar.
// ============================================================

import { createClient } from '@/lib/supabase/server'
import { PageHeading } from '@/components/layout/PageHeading'
import { IconBell } from '@/components/icons'
import { KButton } from '@/components/ui/KButton'
import { redirect } from 'next/navigation'
import { loginRedirectPath } from '@/lib/utils/safe-redirect'
import {
  getGroupInviteState,
  getNotifications,
  markAllRead,
  type GroupInviteState,
} from '@/lib/social/notifications'
import { NotificationsList } from './NotificationsList'
import { salaAvisosEnabled } from '@/lib/flags/sala'
import { SalaNotifications } from '@/components/notifications/sala/SalaNotifications'
import { getLocale, getTranslations } from 'next-intl/server'
import { createLogger } from '@/lib/logger'
import type { Metadata } from 'next'

const log = createLogger('notifications')

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('notifications')
  return { title: `${t('title')}` }
}

export default async function NotificationsPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  const locale = await getLocale()
  // El layout ya manda a entrar sin sesión; esto solo cubre el tipo, pero con
  // idioma y `next` por si algún día deja de hacerlo (A28).
  if (!user) redirect(loginRedirectPath(locale, `/${locale}/notifications`))

  const t = await getTranslations('notifications')

  // Fase 8.5 Av1: con `SALA_AVISOS`, el armazón de «Sala»; Av2: sus filas
  // llevan la persona y la portada (Q5), que solo se piden entonces.
  const sala = await salaAvisosEnabled()

  let notifications: Awaited<ReturnType<typeof getNotifications>> = []
  let groupInvites: GroupInviteState = { pendingIds: null, readableGroupIds: [] }
  let fetchError = false
  try {
    notifications = await getNotifications(user.id, { withPeople: sala })
    // G0a: qué invitaciones a grupo siguen abiertas (leídas o no) y qué
    // grupos se pueden abrir ya. No lanza: ante un error, lo sabe la API.
    groupInvites = await getGroupInviteState(user.id, notifications)
  } catch (e) {
    log.error('getNotifications failed', { err: e })
    fetchError = true
  }

  // Av0a: se espera a que quede marcado. La lista pide después un `refresh`
  // para que la campana del layout (que no se vuelve a pintar al navegar)
  // cuente ya lo leído; sin esperar, ese `refresh` aún vería los avisos.
  if (!fetchError) await markAllRead(user.id)

  // Con `SALA_AVISOS`: h1, «Nuevos» y grupos por día; vacío y error con
  // `SalaBlockState`. Apagada, lo de hoy.
  if (sala) {
    return (
      <SalaNotifications
        locale={locale}
        notifications={notifications}
        groupInvites={groupInvites}
        fetchError={fetchError}
        labels={{ title: t('title'), loadError: t('loadError'), retry: t('retry') }}
      />
    )
  }

  return (
    <main className="page-grid [&>*]:max-w-2xl py-8">
      <PageHeading icon={IconBell}>{t('title')}</PageHeading>
      {fetchError ? (
        // A12: un `h2` que se encuentra con los encabezados y «Reintentar»,
        // que recarga la página entera (sin JS), como en el Calendario.
        <div className="flex flex-col items-center justify-center gap-3 rounded-bento bg-surface-default px-6 py-14 text-center max-w-[720px]">
          <h2 className="font-display text-xl font-semibold text-text-primary">{t('loadError')}</h2>
          <KButton asChild variant="tonal" size="lg" className="mt-2">
            <a href={`/${locale}/notifications`}>{t('retry')}</a>
          </KButton>
        </div>
      ) : (
        <NotificationsList notifications={notifications} groupInvites={groupInvites} />
      )}
    </main>
  )
}
