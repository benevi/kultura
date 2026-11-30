'use client'

import dynamic from 'next/dynamic'

/**
 * Importar en «Sala» (fase 8.5 A5), por `next/dynamic` mientras dure la
 * bandera `SALA_AJUSTES`: con la bandera apagada `/settings/import` no
 * descarga el código de «Sala» ni sus hojas.
 */
export const SalaImportLazy = dynamic(() => import('./SalaImport').then((m) => m.SalaImport))
