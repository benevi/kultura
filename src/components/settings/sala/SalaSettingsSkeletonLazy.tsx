'use client'

import dynamic from 'next/dynamic'

/**
 * El esqueleto de Ajustes en «Sala» (fase 8.5 A1) por `next/dynamic`, en su
 * propio archivo: `loading.tsx` solo trae este cargador y no el de la página.
 * Con la bandera `SALA_AJUSTES` apagada no se pinta y su código ni sus hojas
 * se descargan.
 */
export const SalaSettingsSkeletonLazy = dynamic(() =>
  import('./SalaSettingsSkeleton').then((m) => m.SalaSettingsSkeleton)
)
