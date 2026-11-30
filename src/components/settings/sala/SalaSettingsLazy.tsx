'use client'

import dynamic from 'next/dynamic'

/**
 * Ajustes en «Sala» (fase 8.5 A1), por `next/dynamic` mientras dure la
 * bandera `SALA_AJUSTES`: con la bandera apagada `/settings` no descarga el
 * código de «Sala» ni sus hojas. El `import()` va escrito entero: así Next lo
 * ve al pintar en el servidor y enlaza sus hojas en el HTML. Al pasar al
 * 100 % (P-Uso), la página puede importar `SalaSettings` directo.
 */
export const SalaSettingsLazy = dynamic(() => import('./SalaSettings').then((m) => m.SalaSettings))
