'use client'

import dynamic from 'next/dynamic'

/** El aviso de instalar en «Sala», aparte: con `SALA_MARCA` apagada no se descarga. */
export const SalaInstallCardLazy = dynamic(() => import('./SalaInstallCard').then((m) => m.SalaInstallCard))
