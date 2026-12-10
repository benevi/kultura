// ============================================================
// KULTURA — El título original de una obra, con su idioma (biblia §3)
// ------------------------------------------------------------
// Para el rótulo de «Sala»: «Parásitos» / 기생충, marcado con `lang` para que
// el lector de pantalla lo pronuncie bien y salga con su fuente (Noto Sans
// KR / JP). Lo que da cada proveedor:
//   - TMDB: `originalTitle` (en su escritura) y su idioma (`originalLanguage`;
//     en películas desde F4).
//   - AniList: el nativo (`metadata.nativeTitle`); si no lo hay, el romaji
//     (`ja-Latn`). Su idioma sale de la escritura y, si solo hay caracteres
//     chinos (han), del país (`metadata.countryOfOrigin`: un donghua chino
//     no es japonés).
// Sin idioma seguro devuelve `lang: null`: se enseña, pero sin marcar.
// `originalTitleFact` es el de la franja de datos (F4): el original tal como
// lo da el proveedor (el romaji en AniList), con el nombre de su idioma.
// ============================================================

import type { MediaItem } from "@/types/media";

export interface OriginalTitle {
  text: string;
  lang: string | null;
}

const HANGUL = /[ᄀ-ᇿ㄰-㆏가-힯]/;
const KANA = /[぀-ヿㇰ-ㇿ]/;
const HAN = /[㐀-䶿一-鿿]/;
const LANG = /^[a-z]{2,3}$/;
/** Códigos de TMDB que no son BCP 47: `cn` es su cantonés; `xx` y `zxx`, sin idioma. */
const TMDB_LANG: Record<string, string | null> = { cn: "yue", xx: null, zxx: null };

/** Código de idioma de TMDB → BCP 47 (`cn` → `yue`); `null` si no hay idioma. */
export function bcp47(code: string | undefined): string | null {
  if (!code || !LANG.test(code)) return null;
  return code in TMDB_LANG ? TMDB_LANG[code] : code;
}

/** Idioma por la escritura, solo donde no hay duda (hangul → coreano, kana → japonés). */
export function scriptLang(text: string): string | null {
  if (HANGUL.test(text)) return "ko";
  if (KANA.test(text)) return "ja";
  return null;
}

/** País de origen de AniList (`countryOfOrigin`, ISO 3166) → idioma. */
const COUNTRY_LANG: Record<string, string> = { JP: "ja", KR: "ko", CN: "zh", TW: "zh" };

/** Idioma de una obra de AniList por su país; `null` si no lo da o no se conoce. */
export function countryLang(country: unknown): string | null {
  return typeof country === "string" ? (COUNTRY_LANG[country.toUpperCase()] ?? null) : null;
}

/**
 * Idioma del título nativo de AniList: el de su escritura (hangul, kana) y,
 * si solo tiene caracteres chinos (han), el de su país (un manhua es chino);
 * sin país, japonés, como casi todo AniList.
 */
export function nativeTitleLang(native: string, country?: unknown): string | null {
  return scriptLang(native) ?? (HAN.test(native) ? (countryLang(country) ?? "ja") : null);
}

const text = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);

/** Lo que hace falta de una obra para su título original (la ficha o el calendario). */
export type TitleSource = Pick<MediaItem, "type" | "title" | "originalTitle" | "metadata">;

export function originalTitleOf(item: TitleSource): OriginalTitle | null {
  const m = item.metadata ?? {};
  const japaneseSource = item.type === "anime" || item.type === "manga";

  const native = text(m.nativeTitle);
  if (native && native !== item.title) {
    return { text: native, lang: nativeTitleLang(native, m.countryOfOrigin) };
  }

  const original = text(item.originalTitle);
  if (!original || original === item.title) return null;
  return { text: original, lang: originalLang(item, original, japaneseSource) };
}

/**
 * Idioma del título que se enseña (el h1 de la ficha), WCAG 3.1.2: si es el
 * nativo, el suyo; si es el original, el que declara el proveedor; si no, el
 * de su escritura (hangul, kana). `null` si no se sabe o si es el de la página.
 * El normalizador vacía `originalTitle` cuando coincide con el título
 * (`normalizer.ts`): sin él, el título que se ve es el original.
 * El romaji no se marca (como en el calendario): con «ja», el lector de
 * pantalla lo leería letra a letra.
 */
export function shownTitleLang(item: TitleSource, locale: string): string | null {
  const title = text(item.title);
  if (!title) return null;
  const native = text(item.metadata?.nativeTitle);
  const original = text(item.originalTitle);
  const japaneseSource = item.type === "anime" || item.type === "manga";

  let lang: string | null;
  if (native && native === title) lang = nativeTitleLang(native, item.metadata?.countryOfOrigin);
  else if (japaneseSource && native) lang = scriptLang(title);
  else if (!original || original === title)
    lang = bcp47(text(item.metadata?.originalLanguage)?.toLowerCase()) ?? scriptLang(title);
  else lang = scriptLang(title);

  const pageLang = locale.split("-")[0].toLowerCase();
  return lang && lang.split("-")[0] !== pageLang ? lang : null;
}

function originalLang(item: TitleSource, original: string, japaneseSource: boolean): string | null {
  const declared = bcp47(text(item.metadata?.originalLanguage)?.toLowerCase());
  if (declared) return declared;
  const byScript = scriptLang(original);
  if (byScript) return byScript;
  // El romaji de AniList y MangaDex: el idioma de su país (japonés si no lo
  // da) en letra latina; el pinyin de un donghua es `zh-Latn`.
  if (japaneseSource && !HAN.test(original)) return `${countryLang(item.metadata?.countryOfOrigin) ?? "ja"}-Latn`;
  return null;
}

/**
 * El título original para la franja de datos (F4): el que da el proveedor
 * (`originalTitle`: el de TMDB, el romaji de AniList) o, sin él, el nativo.
 * Solo si no es el título que se ve.
 */
export function originalTitleFact(item: MediaItem): OriginalTitle | null {
  const original = text(item.originalTitle);
  if (original && original !== item.title) {
    return { text: original, lang: originalLang(item, original, item.type === "anime" || item.type === "manga") };
  }
  return originalTitleOf(item);
}

/** El nombre de un idioma en el de la página («japonés»), o `null` si no se sabe. */
export function languageName(lang: string | null, locale: string): string | null {
  if (!lang) return null;
  const code = lang.split("-")[0];
  try {
    const name = new Intl.DisplayNames([locale], { type: "language" }).of(code);
    return name && name !== code ? name : null;
  } catch {
    return null;
  }
}
