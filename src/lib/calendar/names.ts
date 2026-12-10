// ============================================================
// KULTURA — Calendario (fase 8.5 Cal2): el idioma del título y el original
//
// La biblia (§3) pide el título en el idioma de la persona y, debajo, el
// original en su escritura marcado con su idioma; WCAG 3.1.2 pide `lang` en
// lo que no está en el idioma de la página («葬送のフリーレン» leído con voz
// castellana, K10). El catálogo (`media`) no guarda el original: sale de la
// misma respuesta del proveedor que da las fechas (TMDB `original_name` /
// `original_title` y `original_language`; AniList `title { romaji native }`).
// RAWG y MangaDex no lo dan en esa respuesta: sin `lang` ni original.
// ============================================================

import { bcp47, nativeTitleLang, originalTitleOf, scriptLang } from '@/lib/media/original-title'
import type { CalendarCandidate, CalendarEvent } from './types'

/** Lo que da el proveedor sobre el nombre de la obra. */
export interface ProviderNames {
  /** TMDB `original_name` / `original_title`; AniList, el romaji. */
  originalTitle?: string | null
  /** TMDB `original_language` («ja», «ko», «cn»…). */
  originalLanguage?: string | null
  /** AniList `title.native`. */
  nativeTitle?: string | null
  /** AniList `countryOfOrigin` (JP, KR, CN, TW): el idioma de un nativo solo con han. */
  countryOfOrigin?: string | null
}

const clean = (v: string | null | undefined) => (typeof v === 'string' && v.trim() ? v.trim() : null)

/**
 * `titleLang` y `originalTitle` de los eventos de una obra. `titleLang` solo
 * si el título que se enseña es el original o el nativo (y no es del idioma
 * de la página), o si su escritura no deja dudas (hangul, kana).
 */
export function calendarNames(
  c: Pick<CalendarCandidate, 'type' | 'title'>,
  names: ProviderNames,
  locale: string
): Pick<CalendarEvent, 'titleLang' | 'originalTitle'> {
  const title = c.title.trim()
  if (!title) return {}
  const originalTitle = clean(names.originalTitle)
  const nativeTitle = clean(names.nativeTitle)
  const originalLanguage = clean(names.originalLanguage)?.toLowerCase()
  const countryOfOrigin = clean(names.countryOfOrigin)
  const japaneseSource = c.type === 'anime' || c.type === 'manga'

  let lang: string | null
  if (nativeTitle && nativeTitle === title) lang = nativeTitleLang(nativeTitle, countryOfOrigin)
  else if (originalTitle && originalTitle === title)
    // El romaji de AniList no se marca: los lectores de pantalla solo miran
    // «ja» y lo leerían con voz japonesa, letra a letra. La de la página lo lee bien.
    lang = japaneseSource && nativeTitle ? null : (bcp47(originalLanguage) ?? scriptLang(title))
  else lang = scriptLang(title)
  const pageLang = locale.split('-')[0].toLowerCase()

  // Si se enseña ya el nativo, el romaji debajo no es «el original en su escritura».
  const original = nativeTitle === title ? null : originalTitleOf({
    type: c.type,
    title,
    originalTitle: originalTitle ?? undefined,
    metadata: {
      ...(nativeTitle ? { nativeTitle } : {}),
      ...(originalLanguage ? { originalLanguage } : {}),
      ...(countryOfOrigin ? { countryOfOrigin } : {}),
    },
  })
  return {
    ...(lang && lang.split('-')[0] !== pageLang ? { titleLang: lang } : {}),
    ...(original ? { originalTitle: original } : {}),
  }
}
