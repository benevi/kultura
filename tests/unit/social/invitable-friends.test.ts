// ============================================================
// KULTURA — getInvitableFriends (fase 8.5 G0b)
// Si no se pueden leer los miembros o las invitaciones pendientes, lanza:
// antes se ofrecía a miembros y la invitación fallaba después.
// ============================================================

import { describe, it, expect, vi, beforeEach } from 'vitest'

type Res = { data: unknown; error: { message: string } | null }
let results: Record<string, Res> = {}

function chain(table: string) {
  const q = {
    select: () => q,
    eq: () => q,
    or: () => q,
    then: (resolve: (r: Res) => unknown) => resolve(results[table]),
  }
  return q
}

vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({ from: (table: string) => chain(table) }),
}))

import { getInvitableFriends } from '@/lib/social/groups'

const OWNER = 'owner-1'
const friendRow = (id: string, username: string) => ({
  requester_id: OWNER,
  receiver_id: id,
  requester: null,
  receiver: { id, username, avatar_color: 'pink', avatar_initials: username.slice(0, 2).toUpperCase() },
})

describe('getInvitableFriends', () => {
  beforeEach(() => {
    results = {
      friendships: { data: [friendRow('u-ana', 'ana'), friendRow('u-bea', 'bea'), friendRow('u-cris', 'cris')], error: null },
      group_members: { data: [{ user_id: OWNER }, { user_id: 'u-ana' }], error: null },
      group_invitations: { data: [{ invitee_id: 'u-bea' }], error: null },
    }
  })

  it('excluye a los miembros y a quien tiene una invitación pendiente', async () => {
    expect((await getInvitableFriends('g-1', OWNER)).map((f) => f.username)).toEqual(['cris'])
  })

  it('lanza si no se pueden leer los miembros', async () => {
    results.group_members = { data: null, error: { message: 'boom' } }
    await expect(getInvitableFriends('g-1', OWNER)).rejects.toThrow(/invitable friends: boom/)
  })

  it('lanza si no se pueden leer las invitaciones pendientes', async () => {
    results.group_invitations = { data: null, error: { message: 'boom' } }
    await expect(getInvitableFriends('g-1', OWNER)).rejects.toThrow(/invitable friends: boom/)
  })
})
