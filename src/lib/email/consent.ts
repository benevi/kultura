// ============================================================
// KULTURA — Consentimiento del correo semanal (F-28, CRE-9; RGPD art. 7.1)
//
// Lo que la persona acepta es el texto `settings.weeklyEmailConsent` en su
// idioma. Se guarda QUÉ versión aceptó y cuándo (email_preferences y
// email_consent_events). Si el texto cambia, cambia la versión: el test
// `tests/unit/calendar-email/token-consent.test.ts` compara la huella SHA-256 de los dos
// idiomas con la de aquí y falla si alguien retoca el texto sin subirla.
// El servidor rechaza (409) un alta con una versión que no es la vigente: la
// página tenía el texto viejo. Doble opt-in: la versión viaja firmada en el
// enlace de confirmación y el consentimiento se registra al pulsarlo
// (email_confirm_weekly); si entretanto cambió el texto, no se activa.
// ============================================================

export const WEEKLY_EMAIL_CONSENT_VERSION = '2026-12-v2'

/** Huella del texto aceptado en cada idioma (sha256 hex de la cadena exacta). */
export const WEEKLY_EMAIL_CONSENT_SHA256: Readonly<Record<'es' | 'en', string>> = {
  es: '1218d4de19143c6fdbcea9747303b89ff6525619832e8436ddb9e90dc8a7e933',
  en: '2258208e3249e20c4f8893e777205e0e75eb7a4b99e02b05042034e49be017e0',
}

export function isCurrentConsentVersion(value: unknown): boolean {
  return value === WEEKLY_EMAIL_CONSENT_VERSION
}
