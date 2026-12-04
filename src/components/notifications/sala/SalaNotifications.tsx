// ============================================================
// KULTURA — /notifications en «Sala» (fase 8.5 Av1, bandera SALA_AVISOS)
// El armazón: `h1`, la lista por grupos (`SalaNotificationsList`) y, si no se
// han podido leer, `SalaBlockState` de error con «Reintentar» (recarga
// completa, sin JS, como en el Calendario). De servidor y síncrono: los
// textos llegan ya traducidos de la página. Las hojas de «Sala», con
// `SalaChromeAssets`.
// ============================================================

import type { AppNotification, GroupInviteState } from '@/lib/social/notifications'
import { SalaChromeAssets } from '@/components/layout/sala/SalaChromeAssets'
import { SalaBlockState } from '@/components/sala/SalaBlockState'
import { salaButtonClasses } from '@/components/sala/sala-button-classes'
import { SalaNotificationsList } from './SalaNotificationsList'

interface Props {
  locale: string
  notifications: AppNotification[]
  groupInvites: GroupInviteState
  fetchError: boolean
  labels: { title: string; loadError: string; retry: string }
}

export function SalaNotifications({ locale, notifications, groupInvites, fetchError, labels }: Props) {
  return (
    // `id="main"`: el destino del enlace de salto ya en el HTML (con
    // streaming, el `<main>` del esqueleto se sustituye).
    <main id="main" data-sala-notifications="" className="page-grid [&>*]:max-w-2xl py-6 md:py-8 font-sala-text text-sala-ink">
      <SalaChromeAssets />
      <header className="mb-8">
        <h1 className="sala-type-heading [overflow-wrap:anywhere]">{labels.title}</h1>
      </header>
      {fetchError ? (
        <SalaBlockState
          tone="error"
          title={labels.loadError}
          action={
            <a href={`/${locale}/notifications`} className={salaButtonClasses('primary')}>
              {labels.retry}
            </a>
          }
        />
      ) : (
        <SalaNotificationsList notifications={notifications} groupInvites={groupInvites} now={new Date().toISOString()} />
      )}
    </main>
  )
}
