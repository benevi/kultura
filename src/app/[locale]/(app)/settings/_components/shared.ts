/** Estado y acciones de Ajustes; cada sección toma solo lo suyo con `Pick`. */
export type { AccountSettings } from '@/hooks/useAccountSettings'
export { formatDay } from '@/lib/settings/format-day'

/** Rótulo en versalitas encima de cada sección. */
export const eyebrow = 'text-meta font-extrabold uppercase tracking-wide text-text-tertiary mb-3'
/** Relleno de cada fila de una tarjeta de Ajustes. */
export const row = 'px-5 py-4 sm:px-6 sm:py-5'
