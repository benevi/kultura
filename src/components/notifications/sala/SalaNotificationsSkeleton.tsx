// ============================================================
// KULTURA — El esqueleto de /notifications en «Sala» (fase 8.5 Av1, `loading.tsx`)
// La forma de lo que llega: el título, un rótulo y cinco filas sobre el
// panel. Late tres veces y se queda quieto (biblia §6); con movimiento
// reducido, quieto desde el principio. La carga se anuncia una vez
// (`role="status"`). Sin `aria-busy` en el `main`: algunos lectores callan
// las regiones vivas de dentro de lo que está «ocupado».
// De servidor; las hojas de «Sala» llegan con `SalaChromeAssets`.
// ============================================================

import { SalaChromeAssets } from '@/components/layout/sala/SalaChromeAssets'

const ESPERA = 'animate-sala-wait motion-reduce:animate-none'
const LINEA = 'block bg-sala-panel forced-colors:border forced-colors:border-[GrayText]'

export function SalaNotificationsSkeleton({ loadingLabel }: { loadingLabel: string }) {
  return (
    <main
      id="main"
      data-sala-notifications-skeleton=""
      className="page-grid [&>*]:max-w-2xl py-6 md:py-8 font-sala-text text-sala-ink"
    >
      <SalaChromeAssets />
      <p role="status" className="sr-only">
        {loadingLabel}
      </p>
      <div aria-hidden="true" className={`mb-8 ${ESPERA}`}>
        <span className={`${LINEA} h-[1.875rem] w-40 max-w-full md:h-10`} />
      </div>
      <div aria-hidden="true" className={`mb-3 ${ESPERA}`}>
        <span className={`${LINEA} h-5 w-28`} />
      </div>
      <div aria-hidden="true" className={`flex flex-col gap-0.5 ${ESPERA}`}>
        {[0, 1, 2, 3, 4].map((i) => (
          <span key={i} className={`${LINEA} h-[4.5rem] w-full`} />
        ))}
      </div>
    </main>
  )
}
