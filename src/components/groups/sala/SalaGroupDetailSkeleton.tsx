'use client'

// ============================================================
// KULTURA — El esqueleto del detalle de un grupo en «Sala» (fase 8.5 G3)
// La forma de lo que llega: la franja con el icono y el nombre, la línea de
// datos, los botones y, debajo, el muro y «Miembros». Late tres veces y se
// queda quieto (biblia §6); con movimiento reducido, quieto desde el
// principio. La carga se anuncia una vez (`role="status"`).
// ============================================================

import '@/styles/sala/tokens.css'
import '@/styles/sala/fonts.css'

const ESPERA = 'animate-sala-wait motion-reduce:animate-none'
const LINEA = 'block forced-colors:border forced-colors:border-[GrayText]'

export function SalaGroupDetailSkeleton({ loadingLabel }: { loadingLabel: string }) {
  return (
    <main
      data-sala-group-skeleton=""
      aria-busy="true"
      className="page-grid [&>*]:max-w-3xl py-6 md:py-8 font-sala-text text-sala-ink"
    >
      <p role="status" className="sr-only">
        {loadingLabel}
      </p>
      <div aria-hidden="true" className={ESPERA}>
        <div className="flex items-center gap-4 bg-sala-panel p-4 sm:gap-6 sm:p-6">
          <span className={`${LINEA} h-16 w-16 shrink-0 bg-sala-background sm:h-20 sm:w-20`} />
          <span className={`${LINEA} h-9 w-2/3 max-w-full bg-sala-background md:h-12`} />
        </div>
        <span className={`${LINEA} mt-4 h-4 w-40 bg-sala-panel`} />
        <span className={`${LINEA} mt-4 h-12 w-36 bg-sala-panel`} />
        <div className="mt-8 grid gap-6 md:grid-cols-3">
          <div className="flex flex-col gap-4 md:col-span-2">
            {[0, 1, 2].map((i) => (
              <span key={i} className={`${LINEA} h-28 bg-sala-panel`} />
            ))}
          </div>
          <div className="flex flex-col gap-1">
            {[0, 1, 2, 3].map((i) => (
              <span key={i} className={`${LINEA} min-h-sala-target bg-sala-panel`} />
            ))}
          </div>
        </div>
      </div>
    </main>
  )
}
