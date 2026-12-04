// ============================================================
// KULTURA — Número de la campana (fase 8.5 Av0a)
// La campana contaba invitaciones a grupo que Avisos no enseña (G0d: alguien
// con quien hay un bloqueo). Ahora cuenta lo mismo que la lista.
// ============================================================

import { describe, it, expect, vi, beforeEach } from 'vitest'

const ME = 'u-me'
let count: number | null = 0
let countError: unknown = null
let invites: unknown[] = []
let invitesError: unknown = null
const rpc = vi.fn()
const selects: string[] = []
/** Filtros `eq` de la consulta de invitaciones (la que no es `head`). */
let inviteFilters: [string, unknown][] = []

vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({
    from: () => {
      let head = false
      const q = {
        select: (cols: string, opts?: { head?: boolean }) => {
          selects.push(cols)
          head = !!opts?.head
          return q
        },
        eq: (col: string, val: unknown) => {
          if (!head) inviteFilters.push([col, val])
          return q
        },
        is: () => q,
        limit: () => q,
        then: (resolve: (v: unknown) => unknown) =>
          resolve(head ? { count, error: countError } : { data: invites, error: invitesError }),
      }
      return q
    },
    rpc,
  }),
}))

import { getUnreadCount } from '@/lib/social/notifications'

const invite = (from: unknown) => ({ payload: { fromUserId: from, groupId: 'g', invitationId: 'i' } })

beforeEach(() => {
  rpc.mockReset()
  selects.length = 0
  inviteFilters = []
  count = 0
  countError = null
  invites = []
  invitesError = null
})

describe('getUnreadCount', () => {
  it('sin nada sin leer: 0 y una sola consulta', async () => {
    expect(await getUnreadCount(ME)).toBe(0)
    expect(selects).toHaveLength(1)
    expect(rpc).not.toHaveBeenCalled()
  })

  it('ante un error, 0', async () => {
    count = 4
    countError = { code: 'XX000' }
    expect(await getUnreadCount(ME)).toBe(0)
  })

  it('sin invitaciones a grupo sin leer: el número tal cual', async () => {
    count = 3
    expect(await getUnreadCount(ME)).toBe(3)
    expect(rpc).not.toHaveBeenCalled()
  })

  it('no cuenta las invitaciones de alguien con bloqueo', async () => {
    count = 5
    invites = [invite('u-ana'), invite('u-bruno'), invite('u-bruno')]
    rpc.mockImplementation(async (_fn: string, { p_other }: { p_other: string }) => ({
      data: p_other === 'u-bruno',
      error: null,
    }))
    expect(await getUnreadCount(ME)).toBe(3)
    // Solo invitaciones a grupo: una recomendación de alguien con bloqueo sí sale en la lista.
    expect(inviteFilters).toContainEqual(['type', 'group_invite'])
    expect(inviteFilters).toContainEqual(['user_id', ME])
  })

  it('sin bloqueos: el número tal cual', async () => {
    count = 2
    invites = [invite('u-ana')]
    rpc.mockResolvedValue({ data: false, error: null })
    expect(await getUnreadCount(ME)).toBe(2)
  })

  it('si no se pueden leer las invitaciones, el número tal cual', async () => {
    count = 2
    invitesError = { code: 'XX000' }
    expect(await getUnreadCount(ME)).toBe(2)
    expect(rpc).not.toHaveBeenCalled()
  })

  it('una invitación sin quien invita cuenta', async () => {
    count = 1
    invites = [invite(undefined)]
    expect(await getUnreadCount(ME)).toBe(1)
    expect(rpc).not.toHaveBeenCalled()
  })
})
