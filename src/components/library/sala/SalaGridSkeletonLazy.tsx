'use client'

import dynamic from 'next/dynamic'

/** `SalaGridSkeleton` por `next/dynamic`: con la bandera apagada ni su código ni sus hojas se descargan. */
export const SalaGridSkeletonLazy = dynamic(() => import('./SalaGridSkeleton').then((m) => m.SalaGridSkeleton))
