'use client'

// La hoja de los títulos sin póster de «Sala» (`title.css`) para la rejilla de
// puntuar (En4). Este módulo solo se carga con `next/dynamic` desde
// `SalaWelcomeAssets`, que solo pinta `SalaWelcomeShell`: con SALA_ENTRADA
// apagada, /welcome no la pide.
import '@/styles/sala/title.css'

export default function SalaWelcomeTitleStyles() {
  return null
}
