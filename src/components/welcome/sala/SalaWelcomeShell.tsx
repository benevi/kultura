// ============================================================
// KULTURA — Armazón de la bienvenida en «Sala» (fase 8.5 En3, bandera SALA_ENTRADA)
//
// Siempre en oscuro (Q16), sobre el fondo de «Sala», sin tarjeta. La cabecera
// (logo y «Saltar») y los pasos los pinta `WelcomeFlow`, que sabe en qué paso
// está; aquí, el fondo y el pie de la entrada: enlaces legales y atribución de
// los catálogos (A24: la bienvenida enseña portadas y datos de TMDB, RAWG…).
// ============================================================

import type { ReactNode } from 'react'
import { SalaChromeAssets } from '@/components/layout/sala/SalaChromeAssets'
import { SalaWelcomeAssets } from './SalaWelcomeAssets'
import { renderSalaAuthFooter } from '@/components/auth/sala/SalaAuthShell'

export async function SalaWelcomeShell({ locale, children }: { locale: string; children: ReactNode }) {
  return (
    <div
      data-theme="dark"
      data-sala-entrada=""
      data-sala-welcome=""
      className="flex min-h-dvh flex-col bg-sala-background font-sala-text text-sala-ink"
    >
      <SalaChromeAssets />
      <SalaWelcomeAssets />
      {children}
      {await renderSalaAuthFooter(locale)}
    </div>
  )
}
