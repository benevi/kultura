'use client'

import dynamic from 'next/dynamic'

/** Sugerencias en «Sala», aparte: con `SALA_AJUSTES` apagada no se descarga. */
export const SalaSuggestionsLazy = dynamic(() => import('./SalaSuggestions').then((m) => m.SalaSuggestions))
