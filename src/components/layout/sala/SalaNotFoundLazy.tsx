'use client'

import dynamic from 'next/dynamic'

/** `SalaNotFound` en su propio trozo: con la bandera apagada no se descarga. */
export const SalaNotFoundLazy = dynamic(() => import('./SalaNotFound').then((m) => m.SalaNotFound))
