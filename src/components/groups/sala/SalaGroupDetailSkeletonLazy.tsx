'use client'

import dynamic from 'next/dynamic'

/**
 * El esqueleto del detalle de un grupo en «Sala» (fase 8.5 G3) por
 * `next/dynamic`, en su propio archivo: `loading.tsx` solo trae este cargador.
 * Con la bandera `SALA_GRUPOS` apagada no se pinta ni se descarga.
 */
export const SalaGroupDetailSkeletonLazy = dynamic(() =>
  import('./SalaGroupDetailSkeleton').then((m) => m.SalaGroupDetailSkeleton)
)
