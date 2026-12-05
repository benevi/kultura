// ============================================================
// KULTURA — Correo de confirmación del alta (doble opt-in, F-28) · solo servidor
// Mismo armazón que el semanal (`layout.ts`, estética «Sala», Av4): texto
// plano + HTML accesible sin imágenes remotas; todo lo dinámico, escapado.
// ============================================================

import { createTranslator } from 'next-intl'
import es from '../../../messages/es.json'
import en from '../../../messages/en.json'
import { TEXT, emailButton, emailDocument, emailFooter, escapeHtml, oneLine } from './layout'

const MESSAGES = { es, en } as const

export interface OptinEmailInput {
  locale: 'es' | 'en'
  username: string
  confirmUrl: string
  /**
   * Por qué se manda (A5): `requested`, porque lo activó en Ajustes;
   * `email_changed`, porque cambió la dirección de la cuenta y el envío
   * semanal pide confirmar la nueva (esa vez no lo pidió: el texto lo dice).
   */
  reason?: 'requested' | 'email_changed'
  /** URL de la web (`siteUrl()`) para el pie; si falta, el origen de `confirmUrl`. */
  siteUrl?: string
}

export function buildOptinEmail(input: OptinEmailInput): { subject: string; text: string; html: string } {
  const t = createTranslator({ locale: input.locale, messages: MESSAGES[input.locale], namespace: 'email.optin' })
  const username = oneLine(input.username)
  const subject = t('subject')
  const changed = input.reason === 'email_changed'
  const body = changed ? t('bodyNewAddress') : t('body')
  const ignore = changed ? t('ignoreNewAddress') : t('ignore')
  const footer = emailFooter(input.locale, input.siteUrl ?? new URL(input.confirmUrl).origin)
  const text = [
    t('greeting', { username }),
    '',
    body,
    '',
    t('linkText', { url: input.confirmUrl }),
    t('expires'),
    '',
    ignore,
    '',
    '—',
    ...footer.text,
  ].join('\n')
  const h = escapeHtml
  const html = emailDocument({
    locale: input.locale,
    title: subject,
    rows: `
        <tr>
          <td style="padding:0 24px 32px">
            <p style="${TEXT.lead}">${h(t('greeting', { username }))}</p>
            <p style="${TEXT.body};margin-bottom:24px">${h(body)}</p>
            ${emailButton(input.confirmUrl, t('cta'))}
            <p style="${TEXT.small};margin-top:24px;margin-bottom:8px">${h(t('expires'))}</p>
            <p style="${TEXT.small}">${h(ignore)}</p>
          </td>
        </tr>`,
    footer: footer.html,
  })
  return { subject, text, html }
}
