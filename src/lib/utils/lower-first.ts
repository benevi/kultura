/**
 * Un rótulo a mitad de frase: la primera letra en minúscula, salvo que empiece
 * por siglas («TV shows» sigue igual; «Series» → «series»).
 */
export function lowerFirst(text: string, locale: string): string {
  return /^\p{Lu}\p{Lu}/u.test(text) ? text : text.charAt(0).toLocaleLowerCase(locale) + text.slice(1)
}
