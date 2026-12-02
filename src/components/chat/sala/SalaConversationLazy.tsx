'use client'

import dynamic from 'next/dynamic'

/**
 * Una conversación en «Sala» (fase 8.5 C3), por `next/dynamic` mientras dure
 * la bandera `SALA_CHAT`: con la bandera apagada `/chat/[id]` no descarga el
 * código de «Sala» ni sus hojas. El `import()` va escrito entero: así Next lo
 * ve al pintar en el servidor y enlaza sus hojas en el HTML.
 */
export const SalaConversationLazy = dynamic(() => import('./SalaConversation').then((m) => m.SalaConversation))
