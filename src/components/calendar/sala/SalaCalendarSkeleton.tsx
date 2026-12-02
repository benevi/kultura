// ============================================================
// KULTURA — El esqueleto de /calendar en «Sala» (fase 8.5 Cal1, `loading.tsx`)
// La forma de lo que llega: el rótulo, la entradilla, el filtro, un día y
// cuatro filas. Late tres veces y se queda quieto (biblia §6); con
// movimiento reducido, quieto desde el principio. La carga se anuncia una vez
// (`role="status"`: este sí aparece después, mientras se piden las fechas).
// De servidor; las hojas de «Sala» llegan con `SalaChromeAssets`.
// ============================================================

import { SalaChromeAssets } from '@/components/layout/sala/SalaChromeAssets'
import { SalaWorkCardSkeleton } from '@/components/sala/SalaWorkCard'

const ESPERA = 'animate-sala-wait motion-reduce:animate-none'
const LINEA = 'block bg-sala-panel forced-colors:border forced-colors:border-[GrayText]'

export function SalaCalendarSkeleton({ loadingLabel }: { loadingLabel: string }) {
  return (
    <main
      data-sala-calendar-skeleton=""
      aria-busy="true"
      className="page-grid [&>*]:max-w-3xl py-6 md:py-8 font-sala-text text-sala-ink"
    >
      <SalaChromeAssets />
      <p role="status" className="sr-only">
        {loadingLabel}
      </p>
      <div aria-hidden="true" className={`mb-6 flex flex-col gap-3 ${ESPERA}`}>
        <span className={`${LINEA} h-[1.875rem] w-56 max-w-full md:h-10`} />
        <span className={`${LINEA} h-5 w-96 max-w-full`} />
      </div>
      <div aria-hidden="true" className={`mb-8 flex flex-wrap gap-2 ${ESPERA}`}>
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <span key={i} className={`${LINEA} h-11 w-20`} />
        ))}
      </div>
      <div aria-hidden="true" className={`mb-8 ${ESPERA}`}>
        <span className={`${LINEA} h-7 w-40`} />
      </div>
      <div aria-hidden="true" className={`mb-3 ${ESPERA}`}>
        <span className={`${LINEA} h-5 w-48`} />
      </div>
      <div className="flex flex-col gap-3">
        {[0, 1, 2, 3].map((i) => (
          <SalaWorkCardSkeleton key={i} variant="row" />
        ))}
      </div>
    </main>
  )
}
