// ============================================================
// KULTURA — Bloqueos dentro de un grupo (fase 8.5 G0d)
// Con un bloqueo en cualquier sentido no se ven ni las publicaciones ni el
// nombre; el dueño sigue viendo a todos en «Miembros». El número cuenta a
// todos. Si la comprobación falla, cuenta como bloqueo.
// ============================================================

import { describe, it, expect, vi } from 'vitest'
import type { SupabaseClient } from '@supabase/supabase-js'

vi.mock('server-only', () => ({}))

import { blockedAmong } from '@/lib/social/block-check'
import { applyGroupBlocks, groupViewFor } from '@/lib/groups/blocks'
import type { GroupMember, GroupPost } from '@/lib/social/groups'

const ME = 'u-me'
const ANA = 'u-ana'
const BRUNO = 'u-bruno' // yo le bloqueé
const OLGA = 'u-olga' // ella me bloqueó

/** Cliente con `rpc('has_block_with')`: `blocked` dice sí; `failing`, error; `throwing`, lanza. */
function client(opts: { blocked?: string[]; failing?: string[]; throwing?: string[] } = {}) {
  const rpc = vi.fn(async (_fn: string, args: { p_other: string }) => {
    if (opts.throwing?.includes(args.p_other)) throw new Error('red')
    if (opts.failing?.includes(args.p_other)) return { data: null, error: { message: 'boom' } }
    return { data: (opts.blocked ?? []).includes(args.p_other), error: null }
  })
  return { client: { rpc } as unknown as SupabaseClient, rpc }
}

const member = (userId: string, role: 'owner' | 'member' = 'member'): GroupMember => ({
  groupId: 'g-1',
  userId,
  role,
  joinedAt: '2026-11-01T00:00:00Z',
  user: { id: userId, username: userId.slice(2), avatarColor: 'pink', avatarInitials: 'XX' },
})
const post = (id: string, userId: string): GroupPost => ({
  id,
  content: `hola de ${userId}`,
  created_at: '2026-11-01T00:00:00Z',
  user_id: userId,
  users: { username: userId.slice(2), avatar_color: 'pink', avatar_initials: 'XX' },
})

describe('blockedAmong', () => {
  it('pregunta una vez por persona distinta, nunca por quien mira', async () => {
    const { client: c, rpc } = client({ blocked: [BRUNO, OLGA] })
    const out = await blockedAmong(c, ME, [ANA, BRUNO, BRUNO, OLGA, ME, ANA])
    expect([...out].sort()).toEqual([BRUNO, OLGA])
    expect(rpc).toHaveBeenCalledTimes(3)
    expect(rpc.mock.calls.map((c) => c[1].p_other).sort()).toEqual([ANA, BRUNO, OLGA])
  })

  it('ante un error o una excepción, esa persona cuenta como bloqueada', async () => {
    const { client: c } = client({ failing: [ANA], throwing: [OLGA] })
    expect([...(await blockedAmong(c, ME, [ANA, OLGA, BRUNO]))].sort()).toEqual([ANA, OLGA])
  })

  it('sin nadie más, no pregunta', async () => {
    const { client: c, rpc } = client()
    expect((await blockedAmong(c, ME, [ME])).size).toBe(0)
    expect(rpc).not.toHaveBeenCalled()
  })
})

describe('applyGroupBlocks', () => {
  const members = [member(ANA, 'owner'), member(ME), member(BRUNO), member(OLGA)]
  const posts = [post('p1', ANA), post('p2', BRUNO), post('p3', ME), post('p4', OLGA)]
  const blocked = new Set([BRUNO, OLGA])

  it('un miembro: sin publicaciones ni nombre de bloqueados (en los dos sentidos)', () => {
    const view = applyGroupBlocks({ members, posts, isOwner: false }, blocked)
    expect(view.listedMembers.map((m) => m.userId)).toEqual([ANA, ME])
    expect(view.previewMembers.map((m) => m.userId)).toEqual([ANA, ME])
    expect(view.posts.map((p) => p.id)).toEqual(['p1', 'p3'])
  })

  it('el dueño ve a todos en «Miembros», pero no sus publicaciones ni su avatar en la cabecera', () => {
    const view = applyGroupBlocks({ members, posts, isOwner: true }, blocked)
    expect(view.listedMembers.map((m) => m.userId)).toEqual([ANA, ME, BRUNO, OLGA])
    expect(view.previewMembers.map((m) => m.userId)).toEqual([ANA, ME])
    expect(view.posts.map((p) => p.id)).toEqual(['p1', 'p3'])
  })

  it('el número de miembros cuenta a todos, también a los bloqueados', () => {
    expect(applyGroupBlocks({ members, posts, isOwner: false }, blocked).memberCount).toBe(4)
  })

  it('sin bloqueos, todo igual', () => {
    const view = applyGroupBlocks({ members, posts, isOwner: false }, new Set())
    expect(view.listedMembers).toHaveLength(4)
    expect(view.posts).toHaveLength(4)
  })
})

describe('groupViewFor', () => {
  it('pregunta por miembros y autores y aplica la regla', async () => {
    const { client: c, rpc } = client({ blocked: [OLGA] })
    const view = await groupViewFor(c, ME, {
      members: [member(ANA, 'owner'), member(ME), member(OLGA)],
      // Autor que ya no es miembro: también se pregunta.
      posts: [post('p1', OLGA), post('p2', BRUNO)],
      isOwner: false,
    })
    expect(rpc).toHaveBeenCalledTimes(3)
    expect(view.listedMembers.map((m) => m.userId)).toEqual([ANA, ME])
    expect(view.posts.map((p) => p.id)).toEqual(['p2'])
  })

  it('si has_block_with falla, no se enseña a nadie más (sí a quien mira)', async () => {
    const { client: c } = client({ failing: [ANA, OLGA] })
    const view = await groupViewFor(c, ME, {
      members: [member(ANA, 'owner'), member(ME), member(OLGA)],
      posts: [post('p1', ANA), post('p2', ME)],
      isOwner: false,
    })
    expect(view.listedMembers.map((m) => m.userId)).toEqual([ME])
    expect(view.posts.map((p) => p.id)).toEqual(['p2'])
    expect(view.memberCount).toBe(3)
  })
})
