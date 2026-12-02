// ============================================================
// Fase 8.5 Cal0c — Qué ofrece el Calendario del correo semanal según la
// preferencia y el último registro de alta o baja.
// ============================================================

import { describe, it, expect } from 'vitest'
import { emailPromoFor, emailPromoNeedsEvent, isOptinPending, type WeeklyEmailPreference } from '@/lib/email/preferences'

const NOW = Date.parse('2026-12-14T12:00:00Z')
const ago = (hours: number) => new Date(NOW - hours * 3_600_000).toISOString()
const pref = (over: Partial<WeeklyEmailPreference> = {}): WeeklyEmailPreference => ({
  weekly: false,
  consentVersion: null,
  consentedAt: null,
  optinRequestedAt: null,
  confirmedEmailHash: null,
  unsubscribedAt: null,
  ...over,
})

describe('emailPromoFor', () => {
  it('sin preferencia (correo no disponible o lectura fallida) o ya activo: nada', () => {
    expect(emailPromoFor(null, null, NOW)).toBe('hidden')
    expect(emailPromoFor(pref({ weekly: true }), null, NOW)).toBe('hidden')
  })

  it('nunca lo pidió: se ofrece', () => {
    expect(emailPromoFor(pref(), null, NOW)).toBe('offer')
  })

  it('alta pendiente y vigente: «Revisa tu correo»', () => {
    expect(emailPromoFor(pref({ optinRequestedAt: ago(2) }), null, NOW)).toBe('pending')
    // Pedida después de una baja antigua: también.
    expect(emailPromoFor(pref({ optinRequestedAt: ago(2), unsubscribedAt: ago(100) }), null, NOW)).toBe('pending')
  })

  it('alta pendiente caducada (7 días): se vuelve a ofrecer', () => {
    expect(emailPromoFor(pref({ optinRequestedAt: ago(7 * 24 + 1) }), null, NOW)).toBe('offer')
  })

  it('alta pendiente anulada desde Ajustes (baja después de pedirla): nada', () => {
    expect(emailPromoFor(pref({ optinRequestedAt: ago(5), unsubscribedAt: ago(1) }), null, NOW)).toBe('hidden')
  })

  it.each(['settings', 'unsubscribe_page', 'one_click'])('baja expresa (%s): nada', (source) => {
    expect(emailPromoFor(pref({ unsubscribedAt: ago(30) }), { action: 'opt_out', source }, NOW)).toBe('hidden')
  })

  it('baja por cambio de dirección (no la pidió): se vuelve a ofrecer', () => {
    expect(emailPromoFor(pref({ unsubscribedAt: ago(30) }), { action: 'opt_out', source: 'email_changed' }, NOW)).toBe('offer')
  })

  it('con baja y sin registro legible: por prudencia, nada', () => {
    expect(emailPromoFor(pref({ unsubscribedAt: ago(30) }), null, NOW)).toBe('hidden')
  })
})

describe('emailPromoNeedsEvent: el registro solo se lee si cambia la respuesta', () => {
  it.each([
    [null, false],
    [pref(), false],
    [pref({ weekly: true }), false],
    [pref({ optinRequestedAt: ago(2), unsubscribedAt: ago(100) }), false],
    [pref({ unsubscribedAt: ago(30) }), true],
  ])('%#', (p, expected) => {
    expect(emailPromoNeedsEvent(p, NOW)).toBe(expected)
  })
})

describe('isOptinPending', () => {
  it('7 días desde la petición', () => {
    expect(isOptinPending(null, NOW)).toBe(false)
    expect(isOptinPending(ago(7 * 24 - 1), NOW)).toBe(true)
    expect(isOptinPending(ago(7 * 24 + 1), NOW)).toBe(false)
  })
})
