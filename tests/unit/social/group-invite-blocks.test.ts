// ============================================================
// KULTURA — Avisos de invitación a grupo con bloqueo (fase 8.5 G0d)
// Bloquear borra la invitación pendiente, pero el aviso «@x te invitó…» se
// quedaba con su nombre. Con un bloqueo en cualquier sentido (o si no se puede
// saber) ya no sale. El resto de avisos no cambia.
// ============================================================

import { describe, it, expect, vi, beforeEach } from 'vitest'

const ME = 'u-me'
let rows: unknown[] = []
const rpc = vi.fn()

vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({
    from: () => {
      const q = {
        select: () => q,
        eq: () => q,
        order: () => q,
        limit: async () => ({ data: rows, error: null }),
      }
      return q
    },
    rpc,
  }),
}))

import { getNotifications } from '@/lib/social/notifications'

const row = (id: string, type: string, payload: Record<string, unknown>) => ({
  id,
  user_id: ME,
  type,
  payload,
  read_at: null,
  created_at: '2026-11-30T10:00:00Z',
})

beforeEach(() => {
  rpc.mockReset()
  rows = [
    row('n1', 'group_invite', { fromUserId: 'u-ana', fromUsername: 'ana', groupId: 'g1', invitationId: 'i1' }),
    row('n2', 'group_invite', { fromUserId: 'u-bruno', fromUsername: 'bruno', groupId: 'g2', invitationId: 'i2' }),
    row('n3', 'recommendation', { fromUserId: 'u-bruno', fromUsername: 'bruno' }),
    row('n4', 'group_invite', { fromUserId: 'u-ana', fromUsername: 'ana', groupId: 'g3', invitationId: 'i3' }),
  ]
})

describe('getNotifications · invitaciones a grupo con bloqueo', () => {
  it('quita las invitaciones de alguien con bloqueo; deja las demás y el resto de avisos', async () => {
    rpc.mockImplementation(async (_fn: string, { p_other }: { p_other: string }) => ({
      data: p_other === 'u-bruno',
      error: null,
    }))
    const ids = (await getNotifications(ME)).map((n) => n.id)
    expect(ids).toEqual(['n1', 'n3', 'n4'])
    // Una consulta por persona distinta que invita.
    expect(rpc).toHaveBeenCalledTimes(2)
  })

  it('si la comprobación falla, la invitación no sale', async () => {
    rpc.mockResolvedValue({ data: null, error: { message: 'boom' } })
    expect((await getNotifications(ME)).map((n) => n.id)).toEqual(['n3'])
  })

  it('sin invitaciones a grupo, no pregunta', async () => {
    rows = [row('n3', 'recommendation', { fromUserId: 'u-bruno' })]
    expect(await getNotifications(ME)).toHaveLength(1)
    expect(rpc).not.toHaveBeenCalled()
  })
})
