'use client'

import dynamic from 'next/dynamic'

/**
 * Mensajes en «Sala» (fase 8.5 C1), por `next/dynamic` mientras dure la
 * bandera `SALA_CHAT`: con la bandera apagada `/chat` no descarga el código
 * de «Sala» ni sus hojas. El `import()` va escrito entero: así Next lo ve al
 * pintar en el servidor y enlaza sus hojas en el HTML. Al pasar al 100 %
 * (P-Uso), la página puede importar `SalaChat` directo.
 */
export const SalaChatLazy = dynamic(() => import('./SalaChat').then((m) => m.SalaChat))
