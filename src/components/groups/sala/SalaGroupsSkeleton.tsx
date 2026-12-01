'use client'

// ============================================================
// KULTURA — El esqueleto de /groups en «Sala» (fase 8.5 G1, `loading.tsx`)
// La forma de lo que llega: el rótulo, la barra de las dos vistas, el título
// de «Mis grupos» y cuatro filas de grupo (icono y nombre), con el mismo
// ancho que `SalaGroups`. Late tres veces y se queda quieto (biblia §6); con
// movimiento reducido, quieto desde el principio. La carga se anuncia una vez
// (`role="status"`), no una por fila.
//
// Se carga con `next/dynamic` (`SalaGroupsSkeletonLazy`): con la bandera
// apagada `loading.tsx` no trae las hojas de «Sala».
// ============================================================

import '@/styles/sala/tokens.css'
import '@/styles/sala/fonts.css'

const ESPERA = 'animate-sala-wait motion-reduce:animate-none'
const LINEA = 'block forced-colors:border forced-colors:border-[GrayText]'

export function SalaGroupsSkeleton({ loadingLabel }: { loadingLabel: string }) {
  return (
    <main
      data-sala-groups-skeleton=""
      aria-busy="true"
      className="page-grid [&>*]:max-w-3xl py-6 md:py-8 font-sala-text text-sala-ink"
    >
      <p role="status" className="sr-only">
        {loadingLabel}
      </p>
      <div aria-hidden="true" className={ESPERA}>
        <span className={`${LINEA} mb-6 h-9 w-40 max-w-full bg-sala-panel md:h-12`} />
        <span className={`${LINEA} mb-8 h-12 w-full bg-sala-panel`} />
        <span className={`${LINEA} mb-4 h-6 w-36 bg-sala-panel`} />
        <div className="flex flex-col gap-1">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="flex min-h-sala-target items-center gap-3 bg-sala-panel px-4 py-3">
              <span className={`${LINEA} h-12 w-12 shrink-0 bg-sala-background`} />
              <span className="flex flex-1 flex-col gap-2">
                <span className={`${LINEA} h-4 w-40 max-w-full bg-sala-background`} />
                <span className={`${LINEA} h-3 w-28 bg-sala-background`} />
              </span>
            </div>
          ))}
        </div>
      </div>
    </main>
  )
}
