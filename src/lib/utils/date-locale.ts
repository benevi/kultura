/**
 * Formato de fechas y horas de la app: «29 December 2026, 16:01» en inglés,
 * igual en el calendario, los avisos, el chat y el diario. Con `en` a secas,
 * `Intl` usa el de EE. UU. («December 29, 2026 at 4:01 PM»).
 */
export function dateLocale(locale: string): string {
  return locale === 'en' ? 'en-GB' : 'es-ES'
}
