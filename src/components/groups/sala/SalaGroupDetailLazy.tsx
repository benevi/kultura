'use client'

import dynamic from 'next/dynamic'

/**
 * El detalle de un grupo en «Sala» (fase 8.5 G3), por `next/dynamic` mientras
 * dure la bandera `SALA_GRUPOS`: con la bandera apagada `/groups/[id]` no
 * descarga el código de «Sala» ni sus hojas. El `import()` va escrito entero
 * para que Next enlace sus hojas en el HTML del servidor.
 */
export const SalaGroupDetailLazy = dynamic(() => import('./SalaGroupDetail').then((m) => m.SalaGroupDetail))
