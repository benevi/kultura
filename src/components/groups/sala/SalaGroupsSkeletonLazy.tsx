'use client'

import dynamic from 'next/dynamic'

/**
 * El esqueleto de Grupos en «Sala» (fase 8.5 G1) por `next/dynamic`, en su
 * propio archivo: `loading.tsx` solo trae este cargador y no el de la página.
 * Con la bandera `SALA_GRUPOS` apagada no se pinta y su código ni sus hojas
 * se descargan.
 */
export const SalaGroupsSkeletonLazy = dynamic(() =>
  import('./SalaGroupsSkeleton').then((m) => m.SalaGroupsSkeleton)
)
