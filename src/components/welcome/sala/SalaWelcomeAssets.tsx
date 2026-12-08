'use client'

import dynamic from 'next/dynamic'

/** Las hojas propias de la bienvenida en «Sala», por `next/dynamic` (como `SalaChromeAssets`). */
const SalaWelcomeTitleStyles = dynamic(() => import('./SalaWelcomeTitleStyles'))

export function SalaWelcomeAssets() {
  return <SalaWelcomeTitleStyles />
}
