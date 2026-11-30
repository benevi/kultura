'use client'

import dynamic from 'next/dynamic'

/**
 * El esqueleto de Amigos en «Sala» (fase 8.5 AM1) por `next/dynamic`, en su
 * propio archivo: `loading.tsx` solo trae este cargador y no el de la página.
 * Con la bandera `SALA_AMIGOS` apagada no se pinta y su código ni sus hojas
 * se descargan.
 */
export const SalaFriendsSkeletonLazy = dynamic(() =>
  import('./SalaFriendsSkeleton').then((m) => m.SalaFriendsSkeleton)
)
