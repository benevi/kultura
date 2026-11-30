'use client'

import dynamic from 'next/dynamic'

/**
 * Amigos en «Sala» (fase 8.5 AM1), por `next/dynamic` mientras dure la
 * bandera `SALA_AMIGOS`: con la bandera apagada `/friends` no descarga el
 * código de «Sala» ni sus hojas. El `import()` va escrito entero: así Next lo
 * ve al pintar en el servidor y enlaza sus hojas en el HTML. Al pasar al
 * 100 % (P-Uso), la página puede importar `SalaFriends` directo.
 */
export const SalaFriendsLazy = dynamic(() => import('./SalaFriends').then((m) => m.SalaFriends))
