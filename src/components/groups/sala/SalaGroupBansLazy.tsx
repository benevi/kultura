'use client'

import dynamic from 'next/dynamic'

/**
 * «Vetados» de un grupo en «Sala» (fase 8.5 G6), por `next/dynamic` mientras
 * dure la bandera `SALA_GRUPOS`: con la bandera apagada `/groups/[id]` no
 * descarga su código. El `import()` va escrito entero para que Next enlace
 * sus hojas en el HTML del servidor.
 */
export const SalaGroupBansLazy = dynamic(() => import('./SalaGroupBans').then((m) => m.SalaGroupBans))
