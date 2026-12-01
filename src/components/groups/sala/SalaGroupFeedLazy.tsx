'use client'

import dynamic from 'next/dynamic'

/**
 * El muro de un grupo en «Sala» (fase 8.5 G4), por `next/dynamic` mientras
 * dure la bandera `SALA_GRUPOS`: con la bandera apagada `/groups/[id]` no
 * descarga su código. El `import()` va escrito entero para que Next enlace
 * sus hojas en el HTML del servidor.
 */
export const SalaGroupFeedLazy = dynamic(() => import('./SalaGroupFeed').then((m) => m.SalaGroupFeed))
