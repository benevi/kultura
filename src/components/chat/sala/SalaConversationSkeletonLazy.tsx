'use client'

import dynamic from 'next/dynamic'

/**
 * El esqueleto de una conversación en «Sala» (fase 8.5 C3) por `next/dynamic`,
 * en su propio archivo: `loading.tsx` solo trae este cargador. Con la bandera
 * `SALA_CHAT` apagada no se pinta y su código ni sus hojas se descargan.
 */
export const SalaConversationSkeletonLazy = dynamic(() =>
  import('./SalaConversationSkeleton').then((m) => m.SalaConversationSkeleton)
)
