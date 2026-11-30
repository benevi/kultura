'use client'

// ============================================================
// KULTURA — El esqueleto de /friends en «Sala» (fase 8.5 AM1, `loading.tsx`)
// La forma de lo que llega: el rótulo, el título de una sección y cuatro
// filas de persona (avatar, nombre y botón), con el mismo ancho que
// `SalaFriends`. Late tres veces y se queda quieto (biblia §6); con
// movimiento reducido, quieto desde el principio. La carga se anuncia una vez
// (`role="status"`), no una por fila.
//
// Se carga con `next/dynamic` (`SalaFriendsSkeletonLazy`): con la bandera
// apagada `loading.tsx` no trae las hojas de «Sala».
// ============================================================

import '@/styles/sala/tokens.css'
import '@/styles/sala/fonts.css'

const ESPERA = 'animate-sala-wait motion-reduce:animate-none'
const LINEA = 'block forced-colors:border forced-colors:border-[GrayText]'

export function SalaFriendsSkeleton({ loadingLabel }: { loadingLabel: string }) {
  return (
    <main
      data-sala-friends-skeleton=""
      aria-busy="true"
      className="page-grid [&>*]:max-w-2xl py-6 md:py-8 font-sala-text text-sala-ink"
    >
      <p role="status" className="sr-only">
        {loadingLabel}
      </p>
      <div aria-hidden="true" className={ESPERA}>
        <span className={`${LINEA} mb-8 h-9 w-48 max-w-full bg-sala-panel md:h-12`} />
        <span className={`${LINEA} mb-4 h-6 w-36 bg-sala-panel`} />
        <div className="flex flex-col gap-1">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="flex min-h-sala-target items-center gap-3 bg-sala-panel px-4 py-3">
              <span className={`${LINEA} h-8 w-8 shrink-0 rounded-full bg-sala-background`} />
              <span className={`${LINEA} h-4 w-32 bg-sala-background`} />
              <span className={`${LINEA} ml-auto hidden h-12 w-40 bg-sala-background sm:block`} />
            </div>
          ))}
        </div>
      </div>
    </main>
  )
}
