/**
 * «3 de mayo de 2026» / «3 May 2026»: la fecha de Ajustes (borrado programado,
 * alta del correo semanal). Vive aquí y no en `settings/_components` para que
 * «Sala» la use sin tocar las piezas privadas de la pantalla de siempre.
 */
export function formatDay(date: Date, locale: string): string {
  return new Intl.DateTimeFormat(locale === 'en' ? 'en-GB' : 'es-ES', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(date)
}
