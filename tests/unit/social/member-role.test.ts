// ============================================================
// KULTURA — getMemberRole (fase 8.5 G0c)
// Si la lectura falla, lanza: antes devolvía null y la página pintaba
// «Unirse» a un miembro (y pulsarlo, con el alterno, le sacaba).
// ============================================================

import { describe, it, expect, vi } from 'vitest'

type Res = { data: unknown; error: { message: string } | null }
let result: Res = { data: null, error: null }

function chain() {
  const q = {
    select: () => q,
    eq: () => q,
    maybeSingle: async () => result,
  }
  return q
}

vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({ from: () => chain() }),
}))

import { getMemberRole } from '@/lib/social/groups'

describe('getMemberRole', () => {
  it('devuelve el rol', async () => {
    result = { data: { role: 'member' }, error: null }
    expect(await getMemberRole('g-1', 'u-1')).toBe('member')
  })

  it('devuelve null si no es miembro', async () => {
    result = { data: null, error: null }
    expect(await getMemberRole('g-1', 'u-1')).toBeNull()
  })

  it('lanza si la lectura falla (no lo confunde con «no es miembro»)', async () => {
    result = { data: null, error: { message: 'timeout' } }
    await expect(getMemberRole('g-1', 'u-1')).rejects.toThrow('Failed to fetch member role: timeout')
  })
})
