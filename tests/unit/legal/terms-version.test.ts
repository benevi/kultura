/**
 * En0h: /terms «Cambios» promete volver a pedir la casilla cuando un cambio lo
 * exija. `hasAcceptedTerms` compara la versión aceptada con
 * `TERMS_REQUIRED_VERSION`; una aclaración (subir solo `TERMS_VERSION`) no
 * obliga a aceptar de nuevo.
 */
import { describe, it, expect, vi } from 'vitest'
import { hasAcceptedTerms } from '@/lib/account/account-state'
import { TERMS_REQUIRED_VERSION, TERMS_VERSION } from '@/lib/account/identity'

const at = '2026-11-01T10:00:00.000Z'

describe('hasAcceptedTerms con versión', () => {
  it('sin aceptación, no', () => {
    expect(hasAcceptedTerms(null)).toBe(false)
    expect(hasAcceptedTerms({ terms_accepted_at: null, terms_version: TERMS_VERSION })).toBe(false)
  })

  it('la versión vigente y las anteriores hasta la exigida valen', () => {
    expect(hasAcceptedTerms({ terms_accepted_at: at, terms_version: TERMS_VERSION })).toBe(true)
    expect(hasAcceptedTerms({ terms_accepted_at: at, terms_version: TERMS_REQUIRED_VERSION })).toBe(true)
    // 2026-12 solo aclara: quien aceptó la 2026-10 no tiene que volver a hacerlo.
    expect(hasAcceptedTerms({ terms_accepted_at: at, terms_version: '2026-10' })).toBe(true)
  })

  it('una aceptación sin versión cuenta como la primera (2026-10)', () => {
    expect(hasAcceptedTerms({ terms_accepted_at: at, terms_version: null })).toBe(true)
  })

  it('una versión anterior a la exigida vuelve a pedir la casilla', () => {
    expect(hasAcceptedTerms({ terms_accepted_at: at, terms_version: '2026-09' })).toBe(false)
  })

  it('la exigida nunca es posterior a la vigente', () => {
    expect(TERMS_REQUIRED_VERSION <= TERMS_VERSION).toBe(true)
  })
})

describe('hasAcceptedTerms cuando se exige una versión nueva', () => {
  // La versión sale de los metadatos del alta, que escribe el cliente: una
  // mal formada o posterior a la vigente cuenta como la primera, y no se
  // salta la re-aceptación.
  it('solo vale la exigida; lo demás vuelve a pedir la casilla', async () => {
    vi.resetModules()
    vi.doMock('@/lib/account/identity', async (orig) => ({
      ...(await orig<typeof import('@/lib/account/identity')>()),
      TERMS_VERSION: '2027-03',
      TERMS_REQUIRED_VERSION: '2027-03',
    }))
    const { hasAcceptedTerms: check } = await import('@/lib/account/account-state')
    expect(check({ terms_accepted_at: at, terms_version: '2027-03' })).toBe(true)
    for (const v of ['2026-12', '9999-99', '2099-01', 'x', '2027-03-01', null]) {
      expect(check({ terms_accepted_at: at, terms_version: v })).toBe(false)
    }
    vi.doUnmock('@/lib/account/identity')
    vi.resetModules()
  })
})
