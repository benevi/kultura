'use client'

import dynamic from 'next/dynamic'

/**
 * El esqueleto de Mensajes en «Sala» (fase 8.5 C1) por `next/dynamic`, en su
 * propio archivo: `loading.tsx` solo trae este cargador y no el de la página.
 * Con la bandera `SALA_CHAT` apagada no se pinta y su código ni sus hojas se
 * descargan.
 */
export const SalaChatSkeletonLazy = dynamic(() =>
  import('./SalaChatSkeleton').then((m) => m.SalaChatSkeleton)
)
