'use client'

import dynamic from 'next/dynamic'

/**
 * Grupos en «Sala» (fase 8.5 G1), por `next/dynamic` mientras dure la
 * bandera `SALA_GRUPOS`: con la bandera apagada `/groups` no descarga el
 * código de «Sala» ni sus hojas. El `import()` va escrito entero: así Next lo
 * ve al pintar en el servidor y enlaza sus hojas en el HTML. Al pasar al
 * 100 % (P-Uso), la página puede importar `SalaGroups` directo.
 */
export const SalaGroupsLazy = dynamic(() => import('./SalaGroups').then((m) => m.SalaGroups))
