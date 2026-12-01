'use client'

// ============================================================
// KULTURA — El esqueleto de /chat en «Sala» (fase 8.5 C1, `loading.tsx`)
// La forma de lo que llega: el rótulo con «Nueva conversación» y cinco
// conversaciones (avatar, nombre y fecha, último mensaje), con el mismo
// ancho que `SalaChat`. Late tres veces y se queda quieto (biblia §6); con
// movimiento reducido, quieto desde el principio. La carga se anuncia una vez
// (`role="status"`), no una por fila.
//
// Se carga con `next/dynamic` (`SalaChatSkeletonLazy`): con la bandera
// apagada `loading.tsx` no trae las hojas de «Sala».
// ============================================================

import '@/styles/sala/tokens.css'
import '@/styles/sala/fonts.css'

const ESPERA = 'animate-sala-wait motion-reduce:animate-none'
const LINEA = 'block forced-colors:border forced-colors:border-[GrayText]'

export function SalaChatSkeleton({ loadingLabel }: { loadingLabel: string }) {
  return (
    <main
      data-sala-chat-skeleton=""
      aria-busy="true"
      className="page-grid [&>*]:max-w-3xl py-6 md:py-8 font-sala-text text-sala-ink"
    >
      <p role="status" className="sr-only">
        {loadingLabel}
      </p>
      <div aria-hidden="true" className={ESPERA}>
        <div className="mb-6 flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
          <span className={`${LINEA} h-9 w-44 max-w-full bg-sala-panel md:h-12`} />
          <span className={`${LINEA} h-12 w-52 max-w-full bg-sala-panel`} />
        </div>
        <div className="flex flex-col gap-1">
          {[0, 1, 2, 3, 4].map((i) => (
            <div key={i} className="flex min-h-sala-target items-start gap-3 bg-sala-panel px-4 py-3">
              <span className={`${LINEA} h-8 w-8 shrink-0 rounded-full bg-sala-background`} />
              <span className="flex flex-1 flex-col gap-2">
                <span className="flex justify-between gap-3">
                  <span className={`${LINEA} h-4 w-36 max-w-full bg-sala-background`} />
                  <span className={`${LINEA} h-3 w-16 bg-sala-background`} />
                </span>
                <span className={`${LINEA} h-3 w-2/3 bg-sala-background`} />
              </span>
            </div>
          ))}
        </div>
      </div>
    </main>
  )
}
