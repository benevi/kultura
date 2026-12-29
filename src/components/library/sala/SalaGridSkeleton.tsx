'use client'

// ============================================================
// KULTURA — El esqueleto de Biblioteca y Descubrir en «Sala» (`loading.tsx`)
// La forma de lo que llega: los filtros y la rejilla de portadas con las
// mismas columnas que `SalaLibraryGrid` y `SalaDiscoverView`. Con
// `counters`, además el rótulo y los cuatro contadores de Biblioteca. Late
// tres veces y se queda quieto (biblia §6); con movimiento reducido, quieto
// desde el principio. La carga se anuncia una vez (`role="status"`).
//
// Se carga con `next/dynamic` (`SalaGridSkeletonLazy`): con la bandera
// apagada `loading.tsx` no trae las hojas de «Sala».
// ============================================================

import '@/styles/sala/tokens.css'
import '@/styles/sala/fonts.css'

const ESPERA = 'animate-sala-wait motion-reduce:animate-none'
const LINEA = 'block bg-sala-panel forced-colors:border forced-colors:border-[GrayText]'

interface SalaGridSkeletonProps {
  loadingLabel: string
  /** Biblioteca: el rótulo de la página y los contadores por estado. */
  counters?: boolean
}

export function SalaGridSkeleton({ loadingLabel, counters = false }: SalaGridSkeletonProps) {
  return (
    <main data-sala-grid-skeleton="" className="page-grid py-8 font-sala-text text-sala-ink">
      <p role="status" className="sr-only">
        {loadingLabel}
      </p>
      <div aria-hidden="true" className={ESPERA}>
        {counters ? (
          <>
            <span className={`${LINEA} mb-6 h-9 w-56 max-w-full md:h-12`} />
            <div className="mb-6 grid grid-cols-2 gap-2 sm:grid-cols-4">
              {[0, 1, 2, 3].map((i) => (
                <span key={i} className={`${LINEA} h-20`} />
              ))}
            </div>
          </>
        ) : null}
        <div className="mb-8 flex flex-wrap gap-2">
          {[0, 1, 2].map((i) => (
            <span key={i} className={`${LINEA} h-11 w-24`} />
          ))}
        </div>
        <div className="grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
          {Array.from({ length: 12 }, (_, i) => (
            <div key={i} className="flex flex-col gap-2">
              <span className={`${LINEA} aspect-[2/3]`} />
              <span className={`${LINEA} h-5 w-4/5`} />
              <span className={`${LINEA} h-4 w-3/5`} />
            </div>
          ))}
        </div>
      </div>
    </main>
  )
}
