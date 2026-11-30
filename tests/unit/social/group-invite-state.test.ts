// ============================================================
// KULTURA — getGroupInviteState (fase 8.5 G0a)
// Qué invitaciones a grupo siguen abiertas (leídas o no) y qué grupos se
// pueden abrir ya, a partir de los avisos.
// ============================================================

import { describe, it, expect, vi, beforeEach } from 'vitest'
import type { AppNotification } from '@/lib/social/notifications'

const INV_A = '00000000-0000-4000-8000-00000000a001'
const INV_B = '00000000-0000-4000-8000-00000000a002'
const GROUP_PUBLIC = '00000000-0000-4000-8000-00000000b001'
const GROUP_PRIVATE = '00000000-0000-4000-8000-00000000b002'

type Result = { data: { id: string }[] | null; error: { code: string } | null }

const calls: Array<{ table: string; filters: Array<[string, string, unknown]> }> = []
let results: Record<string, Result> = {}

/** Cadena de PostgREST mínima: anota los filtros y responde la tabla. */
function chain(table: string) {
  const entry = { table, filters: [] as Array<[string, string, unknown]> }
  calls.push(entry)
  const q = {
    select: () => q,
    eq: (col: string, v: unknown) => (entry.filters.push(['eq', col, v]), q),
    in: (col: string, v: unknown) => (entry.filters.push(['in', col, v]), q),
    then: (resolve: (r: Result) => unknown) => resolve(results[table]),
  }
  return q
}

vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({ from: (table: string) => chain(table) }),
}))

const { logError } = vi.hoisted(() => ({ logError: vi.fn() }))
vi.mock('@/lib/logger', () => ({
  createLogger: () => ({ error: logError, warn: vi.fn(), info: vi.fn(), debug: vi.fn() }),
}))

import { getGroupInviteState } from '@/lib/social/notifications'

function invite(invitationId: unknown, groupId: unknown, readAt: string | null = '2026-11-30T10:00:00Z'): AppNotification {
  return {
    id: `n-${String(invitationId)}`,
    type: 'group_invite',
    payload: { invitationId, groupId, groupName: 'G', fromUsername: 'ada' },
    readAt,
    createdAt: '2026-11-30T09:00:00Z',
  }
}

describe('getGroupInviteState', () => {
  beforeEach(() => {
    calls.length = 0
    logError.mockClear()
    results = {
      group_invitations: { data: [{ id: INV_A }], error: null },
      groups: { data: [{ id: GROUP_PUBLIC }], error: null },
    }
  })

  it('sin invitaciones a grupo no consulta nada', async () => {
    const recommendation: AppNotification = {
      id: 'r1',
      type: 'recommendation',
      payload: {},
      readAt: null,
      createdAt: '2026-11-30T09:00:00Z',
    }
    expect(await getGroupInviteState('me', [recommendation])).toEqual({ pendingIds: [], readableGroupIds: [] })
    expect(calls).toHaveLength(0)
  })

  it('pide solo las pendientes de quien mira y los grupos que puede leer', async () => {
    const state = await getGroupInviteState('me', [invite(INV_A, GROUP_PUBLIC), invite(INV_B, GROUP_PRIVATE)])
    expect(state).toEqual({ pendingIds: [INV_A], readableGroupIds: [GROUP_PUBLIC] })

    const inv = calls.find((c) => c.table === 'group_invitations')!
    expect(inv.filters).toEqual(
      expect.arrayContaining([
        ['eq', 'invitee_id', 'me'],
        ['eq', 'status', 'pending'],
        ['in', 'id', [INV_A, INV_B]],
      ])
    )
    const groups = calls.find((c) => c.table === 'groups')!
    expect(groups.filters).toEqual([['in', 'id', [GROUP_PUBLIC, GROUP_PRIVATE]]])
  })

  it('descarta ids que no son uuid (un `in` con uno malo rompería toda la consulta) y repetidos', async () => {
    await getGroupInviteState('me', [invite(INV_A, GROUP_PUBLIC), invite(INV_A, GROUP_PUBLIC), invite('x', 42)])
    expect(calls.find((c) => c.table === 'group_invitations')!.filters).toContainEqual(['in', 'id', [INV_A]])
    expect(calls.find((c) => c.table === 'groups')!.filters).toEqual([['in', 'id', [GROUP_PUBLIC]]])
  })

  it('si falla saber las pendientes, devuelve null (los botones salen) y lo registra', async () => {
    results.group_invitations = { data: null, error: { code: '500' } }
    const state = await getGroupInviteState('me', [invite(INV_A, GROUP_PUBLIC)])
    expect(state.pendingIds).toBeNull()
    expect(logError).toHaveBeenCalled()
  })

  it('si falla saber qué grupos se pueden abrir, ninguno enlaza', async () => {
    results.groups = { data: null, error: { code: '500' } }
    const state = await getGroupInviteState('me', [invite(INV_A, GROUP_PUBLIC)])
    expect(state.readableGroupIds).toEqual([])
    expect(state.pendingIds).toEqual([INV_A])
  })
})
