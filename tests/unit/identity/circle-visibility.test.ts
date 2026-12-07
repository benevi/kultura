// ============================================================
// KULTURA — "Popular en tu círculo" respeta "solo yo" (D-04b, F-12) sin leer la visibilidad ajena
// ============================================================

import { describe, it, expect, vi, beforeEach } from 'vitest'

const h = vi.hoisted(() => ({
  usersRead: false,
  mediaIn: vi.fn(),
}))

vi.mock('@/lib/supabase/server', () => ({
  createClient: () => ({
    from: (table: string) => {
      if (table === 'friendships') {
        const c = { select: () => c, eq: () => c, or: async () => ({
          data: [
            { requester_id: 'me', receiver_id: 'ana' },
            { requester_id: 'bea', receiver_id: 'me' },
          ],
          error: null,
        }) }
        return c
      }
      if (table === 'users') {
        h.usersRead = true
        return { select: () => ({ in: async () => ({ data: [], error: null }) }) }
      }
      // user_media: la propia (eq) y la de los amigos (in → in)
      const c: Record<string, unknown> = {}
      c.select = () => c
      c.eq = async () => ({ data: [], error: null })
      c.in = (col: string, values: string[]) => {
        if (col === 'user_id') h.mediaIn(values)
        return col === 'status' ? Promise.resolve({ data: [], error: null }) : c
      }
      return c
    },
  }),
}))

import { getPopularInCircle } from '@/lib/social/circle'

describe('getPopularInCircle — visibilidad', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    h.usersRead = false
  })

  // Fase 8.5: la visibilidad de los amigos no se lee (solo la ve su dueño);
  // un amigo en «Solo yo» no aporta nada porque la RLS (`can_read_library`)
  // le devuelve 0 filas.
  it('pide la biblioteca de todos los amigos y no lee su visibilidad', async () => {
    await getPopularInCircle('me')
    expect(h.mediaIn).toHaveBeenCalledWith(['ana', 'bea'])
    expect(h.usersRead).toBe(false)
  })
})
