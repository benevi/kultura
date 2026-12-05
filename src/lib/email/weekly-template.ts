// ============================================================
// KULTURA — Plantilla del correo semanal (F-28, CRE-9) · solo servidor
//
// Dos versiones del mismo contenido: texto plano (siempre) y HTML accesible
// con el armazón de `layout.ts` (estética «Sala», Av4): `lang`, una sola
// columna de 600 px como máximo, tablas solo de maquetación, un h1, textos de
// enlace que dicen adónde llevan, contraste AA y sin imágenes remotas (ni
// portadas ni píxeles de seguimiento: nada se carga al abrirlo). Todo lo que
// viene de fuera (títulos de los proveedores, nombre de usuario) se escapa.
// Los textos salen de `messages/{es,en}.json` (namespaces `email` y
// `calendar`) con `createTranslator`, igual que en la app.
// ============================================================

import { createTranslator } from 'next-intl'
import es from '../../../messages/es.json'
import en from '../../../messages/en.json'
import { describeEvent, eventTitle, shortDay, type CalendarT } from '@/lib/calendar/format'
import { DOT, EMAIL_COLORS as C, FOOTER_LINK, RULE, TEXT, emailButton, emailDocument, emailFooter, escapeHtml, oneLine } from './layout'
import type { CalendarEvent } from '@/lib/calendar/types'

/** Líneas como máximo en el cuerpo; el resto, "y N más en tu calendario". */
export const WEEKLY_EMAIL_MAX_ITEMS = 12

export interface WeeklyEmailInput {
  locale: 'es' | 'en'
  /** URL de la web (`siteUrl()`) para el pie; si falta, el origen de `calendarUrl`. */
  siteUrl?: string
  username: string
  /** Eventos de la semana, ya ordenados. */
  events: CalendarEvent[]
  calendarUrl: string
  settingsUrl: string
  unsubscribeUrl: string
}

export interface WeeklyEmail {
  subject: string
  text: string
  html: string
}

const MESSAGES = { es, en } as const

export { escapeHtml }

/** Un código BCP 47 sencillo («ja», «zh-Hant»…): lo único que va en `lang`. */
const LANG = /^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$/

export function buildWeeklyEmail(input: WeeklyEmailInput): WeeklyEmail {
  const messages = MESSAGES[input.locale]
  const t = createTranslator({ locale: input.locale, messages, namespace: 'email.weekly' })
  const tc = createTranslator({ locale: input.locale, messages, namespace: 'calendar' }) as unknown as CalendarT

  const shown = input.events.slice(0, WEEKLY_EMAIL_MAX_ITEMS)
  const rest = input.events.length - shown.length
  const rows = shown.map((e) => ({
    day: e.date ? shortDay(e.date, input.locale) : '',
    title: oneLine(eventTitle(e, tc)),
    // A16 (3.1.2): «葬送のフリーレン» con su idioma, como en el Calendario.
    lang:
      e.title.trim() && e.titleLang && LANG.test(e.titleLang) && e.titleLang.split('-')[0] !== input.locale ? e.titleLang : null,
    what: oneLine(describeEvent(e, tc, input.locale)),
  }))
  const username = oneLine(input.username)
  const footer = emailFooter(input.locale, input.siteUrl ?? new URL(input.calendarUrl).origin)

  const subject = oneLine(t('subject', { count: input.events.length }))
  const text = [
    t('greeting', { username }),
    '',
    t('intro'),
    '',
    ...rows.map((r) => `· ${r.day} — ${r.title}: ${r.what}`),
    ...(rest > 0 ? ['', t('more', { count: rest })] : []),
    '',
    `${t('cta')}: ${input.calendarUrl}`,
    '',
    '—',
    t('why'),
    t('manageText', { url: input.settingsUrl }),
    t('unsubscribeText', { url: input.unsubscribeUrl }),
    ...footer.text,
  ].join('\n')

  const h = escapeHtml
  const item = (r: (typeof rows)[number]) => `
                <tr>
                  <td style="padding:12px 0;${RULE};vertical-align:top;width:96px;font-size:14px;line-height:20px;color:${C.secondary};white-space:nowrap">${h(r.day)}</td>
                  <td style="padding:12px 0 12px 12px;${RULE};vertical-align:top;font-size:16px;line-height:22px;color:${C.ink}"><strong${r.lang ? ` lang="${h(r.lang)}"` : ''} dir="auto">${h(r.title)}</strong><br><span style="font-size:14px;line-height:20px;color:${C.secondary}">${h(r.what)}</span></td>
                </tr>`

  const html = emailDocument({
    locale: input.locale,
    title: subject,
    preheader: t('preheader'),
    rows: `
        <tr>
          <td style="padding:0 24px">
            <p style="${TEXT.lead}">${h(t('greeting', { username }))}</p>
            <p style="${TEXT.body}">${h(t('intro'))}</p>
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${rows.map(item).join('')}
            </table>
            ${rest > 0 ? `<p style="${TEXT.small};margin-top:12px">${h(t('more', { count: rest }))}</p>` : ''}
          </td>
        </tr>
        <tr>
          <td style="padding:24px 24px 32px">
            ${emailButton(input.calendarUrl, t('cta'))}
          </td>
        </tr>`,
    footer: `<p style="margin:0 0 8px">${h(t('why'))}</p>
            <p style="margin:0"><a href="${h(input.settingsUrl)}" style="${FOOTER_LINK}">${h(t('manage'))}</a>${DOT}<a href="${h(input.unsubscribeUrl)}" style="${FOOTER_LINK}">${h(t('unsubscribe'))}</a></p>
            ${footer.html}`,
  })

  return { subject, text, html }
}
