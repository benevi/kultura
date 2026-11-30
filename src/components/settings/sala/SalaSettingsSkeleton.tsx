'use client'

// ============================================================
// KULTURA — El esqueleto de /settings en «Sala» (fase 8.5 A1, `loading.tsx`)
// La forma de lo que llega: el rótulo y las secciones con su raya de tinta, su
// `h2` y unas filas, en la misma columna que `SalaSettings`. Late tres veces y
// se queda quieto (biblia §6); con movimiento reducido, quieto desde el
// principio. La carga se anuncia una vez (`role="status"`).
//
// Se carga con `next/dynamic` (`SalaSettingsSkeletonLazy`): con la bandera
// apagada `loading.tsx` no trae las hojas de «Sala».
// ============================================================

import '@/styles/sala/tokens.css'
import '@/styles/sala/fonts.css'

const ESPERA = 'animate-sala-wait motion-reduce:animate-none'
const LINEA = 'block forced-colors:border forced-colors:border-[GrayText]'
/** Filas de cada sección: Perfil, Cuenta, Preferencias, Privacidad. */
const FILAS = [4, 2, 2, 1]

/**
 * `rows`: filas de cada sección. Por defecto, las de Ajustes; Importar (A5)
 * pasa las suyas.
 */
export function SalaSettingsSkeleton({ loadingLabel, rows = FILAS }: { loadingLabel: string; rows?: number[] }) {
  return (
    <main
      data-sala-settings-skeleton=""
      aria-busy="true"
      className="page-grid [&>*]:max-w-[720px] py-6 md:py-8 font-sala-text text-sala-ink"
    >
      <p role="status" className="sr-only">
        {loadingLabel}
      </p>
      <div aria-hidden="true" className={`flex flex-col gap-10 ${ESPERA}`}>
        <span className={`${LINEA} h-9 w-48 max-w-full bg-sala-panel md:h-12`} />
        {rows.map((count, i) => (
          <div key={i} className="flex flex-col gap-6 border-t-2 border-sala-border pt-6">
            <span className={`${LINEA} h-6 w-32 bg-sala-panel`} />
            {Array.from({ length: count }, (_, j) => (
              <span key={j} className={`${LINEA} h-12 w-full max-w-[24rem] bg-sala-panel`} />
            ))}
          </div>
        ))}
      </div>
    </main>
  )
}
