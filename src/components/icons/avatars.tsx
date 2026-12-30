// ============================================================
// KULTURA — Avatares de personaje en «Sala» (E-AVATAR-ICONS)
//
// Misma gramática que el logo (la «K» en bloque): un bloque cuadrado con el
// corte en chaflán abajo a la izquierda, color plano y solo polígonos, sin
// degradados, brillos ni `id` (se repiten en la página). Cada personaje trae
// su propio fondo, así que se ve igual en claro y en oscuro. Dos personajes
// por cada uno de los seis fondos.
//
// Los mismos avatares sirven para los grupos.
// ============================================================

import type { SVGProps } from 'react'

export type AvatarIcon = (props: SVGProps<SVGSVGElement>) => React.JSX.Element

const svgProps = {
  viewBox: '0 0 48 48',
  xmlns: 'http://www.w3.org/2000/svg',
} as const

export const AvatarAstronaut: AvatarIcon = (props) => (
  <svg {...svgProps} {...props}>
    <path fill="#3d6fc4" d="M0 0h48v48H12L0 36z" />
    <path fill="#f2f0eb" d="M15 6h18l8 8v17l-8 8H15l-8-8V14z" />
    <path fill="#1b1a17" d="M16 13h16l4 4v10l-4 4H16l-4-4V17z" />
    <path fill="#e5a43a" d="M16 17h8l-8 8z" />
    <path fill="#f2f0eb" d="M13 41h22l5 7H12v-3z" />
    <path fill="#1b1a17" d="M21 42h6v3h-6z" />
  </svg>
)

export const AvatarRobot: AvatarIcon = (props) => (
  <svg {...svgProps} {...props}>
    <path fill="#e5a43a" d="M0 0h48v48H12L0 36z" />
    <path fill="#1b1a17" d="M22 7h4v7h-4z" />
    <path fill="#1b1a17" d="M20 3h8v6h-8z" />
    <path fill="#1b1a17" d="M10 13h28v27H10z" />
    <path fill="#1b1a17" d="M5 21h5v11H5zM38 21h5v11h-5z" />
    <path fill="#f2f0eb" d="M15 19h7v7h-7zM26 19h7v7h-7z" />
    <path fill="#f2f0eb" d="M15 31h18v5H15z" />
    <path fill="#1b1a17" d="M20 31h2v5h-2zM26 31h2v5h-2z" />
  </svg>
)

export const AvatarCat: AvatarIcon = (props) => (
  <svg {...svgProps} {...props}>
    <path fill="#a8c94a" d="M0 0h48v48H12L0 36z" />
    <path fill="#1b1a17" d="M9 6l10 9h10l10-9v27l-7 8H16l-7-8z" />
    <path fill="#f2f0eb" d="M12 13l5 4.500-5 2zM36 13l-5 4.500 5 2z" />
    <path fill="#a8c94a" d="M14 22h8l-2 6h-4zM26 22h8l-2 6h-4z" />
    <path fill="#1b1a17" d="M17.500 22h1.500v6h-1.500zM29 22h1.500v6H29z" />
    <path fill="#f2f0eb" d="M21.500 31h5L24 34z" />
    <path fill="#1b1a17" d="M2 29h9v2H2zM4 34h9v2H4zM37 29h9v2h-9zM35 34h9v2h-9z" />
  </svg>
)

export const AvatarNinja: AvatarIcon = (props) => (
  <svg {...svgProps} {...props}>
    <path fill="#8a5ab0" d="M0 0h48v48H12L0 36z" />
    <path fill="#1b1a17" d="M16 7h14l9 9v18l-7 8H16l-7-8V16z" />
    <path fill="#f2f0eb" d="M12 19h24v10H12z" />
    <path fill="#1b1a17" d="M15 22h7l-1 4h-5zM26 22h7l-1 4h-5z" />
    <path fill="#1b1a17" d="M39 19l8-5-2 8zM39 24l8 5-7 2z" />
    <path fill="#e4572e" d="M9 13h30v4H9z" />
  </svg>
)

export const AvatarAlien: AvatarIcon = (props) => (
  <svg {...svgProps} {...props}>
    <path fill="#a8c94a" d="M0 0h48v48H12L0 36z" />
    <path fill="#1b1a17" d="M15 5h18l10 10v8L29 43H19L5 23v-8z" />
    <path fill="#f2f0eb" d="M10 18l11 6v6h-5l-6-7zM38 18l-11 6v6h5l6-7z" />
    <path fill="#f2f0eb" d="M21 36h6v2h-6z" />
  </svg>
)

export const AvatarGhost: AvatarIcon = (props) => (
  <svg {...svgProps} {...props}>
    <path fill="#3d6fc4" d="M0 0h48v48H12L0 36z" />
    <path fill="#f2f0eb" d="M16 6h16l8 8v29l-5-5-5 5-6-5-6 5-5-5-5 5V14z" />
    <path fill="#1b1a17" d="M16 17h6v8h-6zM27 17h6v8h-6z" />
    <path fill="#1b1a17" d="M21 29h7v5h-7z" />
  </svg>
)

export const AvatarOwl: AvatarIcon = (props) => (
  <svg {...svgProps} {...props}>
    <path fill="#e5a43a" d="M0 0h48v48H12L0 36z" />
    <path fill="#1b1a17" d="M8 5l11 7h10l11-7v29l-9 9H17l-9-9z" />
    <path fill="#f2f0eb" d="M13 15h7l3 3v8l-3 3h-7l-3-3v-8zM28 15h7l3 3v8l-3 3h-7l-3-3v-8z" />
    <path fill="#1b1a17" d="M14 19h5v6h-5zM29 19h5v6h-5z" />
    <path fill="#e5a43a" d="M24 26l4 4-4 6-4-6z" />
    <path fill="#e5a43a" d="M16 38h6v3h-6zM26 38h6v3h-6z" />
  </svg>
)

export const AvatarFox: AvatarIcon = (props) => (
  <svg {...svgProps} {...props}>
    <path fill="#e4572e" d="M0 0h48v48H12L0 36z" />
    <path fill="#1b1a17" d="M5 4l13 11h12L43 4v22L24 45 5 26z" />
    <path fill="#f2f0eb" d="M9 11l6 6-6 4zM39 11l-6 6 6 4z" />
    <path fill="#f2f0eb" d="M5 26l14 1 5 12v6zM43 26l-14 1-5 12v6z" />
    <path fill="#e5a43a" d="M13 21h7v4h-5zM35 21h-7v4h5z" />
    <path fill="#1b1a17" d="M20 39h8l-4 6z" />
  </svg>
)

export const AvatarDragon: AvatarIcon = (props) => (
  <svg {...svgProps} {...props}>
    <path fill="#3f8a5c" d="M0 0h48v48H12L0 36z" />
    <path fill="#e5a43a" d="M18 10L4 5l8 13zM27 10L17 2l-1 9z" />
    <path fill="#1b1a17" d="M13 27l-8 3 9 3zM14 35l-8 4 8 3z" />
    <path fill="#1b1a17" d="M14 45V30l-4-8v-7l7-6h11l5 7 11 2v10H31l-5 3 16 3-5 7h-8v4z" />
    <path fill="#e5a43a" d="M19 15h11l-3 7h-6z" />
    <path fill="#1b1a17" d="M23.500 15h3v7h-3z" />
    <path fill="#f2f0eb" d="M38 20h3v3h-3z" />
    <path fill="#f2f0eb" d="M32 28h5l-2.500 5zM38 28h4l-2 4z" />
  </svg>
)

export const AvatarOctopus: AvatarIcon = (props) => (
  <svg {...svgProps} {...props}>
    <path fill="#e4572e" d="M0 0h48v48H12L0 36z" />
    <path fill="#1b1a17" d="M16 5h16l7 7v18H9V12z" />
    <path fill="#1b1a17" d="M9 29h7v7l-5 5H5v-5h3l1-1zM39 29h-7v7l5 5h6v-5h-3l-1-1zM18 29h5v11l-4 4h-6v-5h4l1-1zM30 29h-5v11l4 4h6v-5h-4l-1-1z" />
    <path fill="#f2f0eb" d="M13 15h9v10h-9zM26 15h9v10h-9z" />
    <path fill="#1b1a17" d="M17 19h4v5h-4zM27 19h4v5h-4z" />
  </svg>
)

export const AvatarPanda: AvatarIcon = (props) => (
  <svg {...svgProps} {...props}>
    <path fill="#3f8a5c" d="M0 0h48v48H12L0 36z" />
    <path fill="#1b1a17" d="M6 5h11l3 3v8l-3 3H8l-4-4V8zM31 5h11l2 3v7l-4 4h-9l-3-3V8z" />
    <path fill="#f2f0eb" d="M15 9h18l9 9v16l-9 9H15l-9-9V18z" />
    <path fill="#1b1a17" d="M16 19h6v7l-5 6h-5v-8zM32 19h-6v7l5 6h5v-8z" />
    <path fill="#f2f0eb" d="M17 23h3v4h-3zM28 23h3v4h-3z" />
    <path fill="#1b1a17" d="M20 33h8l-4 5z" />
  </svg>
)

export const AvatarWizard: AvatarIcon = (props) => (
  <svg {...svgProps} {...props}>
    <path fill="#8a5ab0" d="M0 0h48v48H12L0 36z" />
    <path fill="#1b1a17" d="M24 2l11 20H13z" />
    <path fill="#1b1a17" d="M7 21h34v5H7z" />
    <path fill="#e5a43a" d="M24 9l2 3 3 2-3 2-2 3-2-3-3-2 3-2z" />
    <path fill="#e5a43a" d="M14 26h20v8H14z" />
    <path fill="#1b1a17" d="M17 27h4v4h-4zM27 27h4v4h-4z" />
    <path fill="#f2f0eb" d="M11 29l8 4h10l8-4v8L24 47 11 37z" />
    <path fill="#1b1a17" d="M20 36h8v2h-8z" />
  </svg>
)

/**
 * Catálogo por clave estable. La clave es lo que se guarda en
 * `users.avatar_icon` / `groups.icon`, así que NO se renombra: cambiarla
 * dejaría huérfanos los avatares ya elegidos.
 */
export const AVATAR_ICONS: Record<string, AvatarIcon> = {
  astronaut: AvatarAstronaut,
  robot: AvatarRobot,
  cat: AvatarCat,
  ninja: AvatarNinja,
  alien: AvatarAlien,
  ghost: AvatarGhost,
  owl: AvatarOwl,
  fox: AvatarFox,
  dragon: AvatarDragon,
  octopus: AvatarOctopus,
  panda: AvatarPanda,
  wizard: AvatarWizard,
}

/** Orden de presentación en el selector. */
export const AVATAR_ICON_KEYS = Object.keys(AVATAR_ICONS)

export function isValidAvatarIcon(value: unknown): value is string {
  return typeof value === 'string' && value in AVATAR_ICONS
}
