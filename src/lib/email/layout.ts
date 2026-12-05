// ============================================================
// KULTURA — Armazón común de los correos (Av4) · solo servidor
//
// La estética «Sala» reducida a lo que sobrevive en los clientes de correo:
// colores fijos del tema claro (`src/styles/sala/tokens.css`), tarjeta sin
// radio (Q10), botón rectangular de tinta de 48 px, separadores finos, fuente
// del sistema y la marca en texto. Sin imágenes remotas ni CSS que dependa de
// `<style>`: todo en línea. `color-scheme: light` lo respetan Apple Mail y
// otros; Gmail (Android, iOS) y Outlook.com invierten los colores por su
// cuenta igualmente: tinta y papel quedan muy contrastados también invertidos,
// pero eso se mira a mano en esos clientes, ninguna prueba lo cubre.
// Contrastes (WCAG 1.4.3): tinta/tarjeta 15,3:1, secundaria/tarjeta 7,2:1,
// secundaria/fondo 6,4:1, tinta/fondo 13,6:1 y tarjeta/tinta (botón) 15,3:1.
// ============================================================

import { createTranslator } from 'next-intl'
import es from '../../../messages/es.json'
import en from '../../../messages/en.json'

const MESSAGES = { es, en } as const

/** Colores del tema claro de «Sala» (los mismos que `--sala-*` en claro). */
export const EMAIL_COLORS = {
  /** Fondo de la página (`--sala-background`). */
  background: '#e6e3dd',
  /** Tarjeta del contenido (la tinta del tema oscuro: el papel más claro de la paleta). */
  card: '#f2f0eb',
  /** Texto y botón (`--sala-ink`). */
  ink: '#1b1a17',
  /** Texto secundario (`--sala-ink-secondary`). */
  secondary: '#524f4a',
  /** Separadores (`--sala-panel`); solo decoración. */
  rule: '#d6d3cc',
} as const

const C = EMAIL_COLORS
const FONT = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif"
const RAWG_URL = 'https://rawg.io'
/** Enlaces del pie: subrayados (no basta el color) y con relleno para el dedo (2.5.8). */
export const FOOTER_LINK = `color:${C.ink};text-decoration:underline;display:inline-block;padding:4px 0`

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

/** Saltos de línea y caracteres de control fuera (un texto no puede inyectar cabeceras ni líneas). */
export function oneLine(value: string): string {
  // eslint-disable-next-line no-control-regex
  return value.replace(/[\u0000-\u001f\u007f]+/g, ' ').trim()
}

/**
 * Pie común a los correos (A25): de dónde salen los datos del calendario
 * (TMDB, RAWG, AniList y MangaDex: `lib/calendar/sources.ts`), con el enlace
 * que pide RAWG y el aviso que pide TMDB, y los textos legales. Solo texto: el
 * logo de TMDB sería una imagen remota que delata cuándo se abre el correo.
 */
export function emailFooter(locale: 'es' | 'en', siteUrl: string): { text: string[]; html: string } {
  const messages = MESSAGES[locale]
  const t = createTranslator({ locale, messages, namespace: 'email.footer' })
  const tmdb = createTranslator({ locale, messages, namespace: 'legal' })('tmdbNotice')
  const base = siteUrl.replace(/\/+$/, '')
  const privacy = `${base}/${locale}/privacy`
  const legal = `${base}/${locale}/legal`
  const h = escapeHtml
  const sourcesHtml = t.markup('sources', {
    rawg: (chunks) => `<a href="${RAWG_URL}" style="${FOOTER_LINK}">${chunks}</a>`,
  })
  const sourcesText = t.markup('sources', { rawg: (chunks) => `${chunks} (${RAWG_URL})` })
  return {
    text: [sourcesText, tmdb, `${t('privacy')}: ${privacy}`, `${t('legal')}: ${legal}`],
    html: `<p style="margin:8px 0 0">${sourcesHtml} ${h(tmdb)}</p>
            <p style="margin:8px 0 0"><a href="${h(privacy)}" style="${FOOTER_LINK}">${h(t('privacy'))}</a>${DOT}<a href="${h(legal)}" style="${FOOTER_LINK}">${h(t('legal'))}</a></p>`,
  }
}

/** Separador «·» entre enlaces: solo visual (un lector diría «punto medio»). */
export const DOT = ' <span aria-hidden="true">·</span> '

/**
 * Botón principal: rectángulo de tinta de 48 px de alto (14 + 20 + 14), sin
 * radio. El relleno va en el enlace (todo él se pulsa) y, para Outlook de
 * escritorio, que no lo aplica a un `<a>`, también en la celda
 * (`mso-padding-alt`, que solo lee Outlook) con su fondo.
 */
export function emailButton(href: string, label: string): string {
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td bgcolor="${C.ink}" style="background:${C.ink};mso-padding-alt:14px 24px"><a href="${escapeHtml(href)}" style="display:inline-block;padding:14px 24px;background:${C.ink};color:${C.card};font-size:16px;line-height:20px;font-weight:700;text-decoration:none">${escapeHtml(label)}</a></td></tr></table>`
}

/** Fila separada por una línea fina (la lista del semanal). */
export const RULE = `border-top:1px solid ${C.rule}`

/** Estilos de texto en línea, para no repetir números. */
export const TEXT = {
  lead: 'margin:0 0 4px;font-size:16px;line-height:24px',
  body: 'margin:0 0 16px;font-size:16px;line-height:24px',
  small: `margin:0;font-size:14px;line-height:20px;color:${C.secondary}`,
} as const

export interface EmailDocumentInput {
  locale: 'es' | 'en'
  /** Asunto: va en `<title>` y en el único `h1`. */
  title: string
  /** Texto que algunos clientes enseñan junto al asunto; oculto en el cuerpo. */
  preheader?: string
  /** Filas (`<tr>…</tr>`) de la tarjeta, después de la marca y el título. */
  rows: string
  /** HTML del pie, fuera de la tarjeta (14 px, secundaria). */
  footer: string
}

/**
 * El documento entero: fondo, tarjeta de 600 px como máximo y pie. Las tablas
 * son solo de maquetación (`role="presentation"`); hay un solo `h1`.
 */
export function emailDocument(input: EmailDocumentInput): string {
  const h = escapeHtml
  return `<!doctype html>
<html lang="${input.locale}" style="color-scheme:light">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light">
<meta name="supported-color-schemes" content="light">
<title>${h(input.title)}</title>
</head>
<body style="margin:0;padding:0;background:${C.background};color:${C.ink};font-family:${FONT}">
${input.preheader ? `<div style="display:none;max-height:0;overflow:hidden;mso-hide:all">${h(input.preheader)}</div>\n` : ''}<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${C.background}">
  <tr>
    <td align="center" style="padding:24px 12px">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:600px;background:${C.card}">
        <tr>
          <td style="padding:32px 24px 8px">
            <p style="margin:0 0 24px;font-size:14px;line-height:20px;font-weight:800;letter-spacing:2px;color:${C.ink}">KULTURA</p>
            <h1 style="margin:0 0 16px;font-size:24px;line-height:30px;font-weight:700;color:${C.ink}">${h(input.title)}</h1>
          </td>
        </tr>${input.rows}
      </table>
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:600px">
        <tr>
          <td style="padding:16px 24px;font-size:14px;line-height:20px;color:${C.secondary}">
            ${input.footer}
          </td>
        </tr>
      </table>
    </td>
  </tr>
</table>
</body>
</html>`
}
