// ============================================================
// KULTURA — Avisos con su persona y su portada (fase 8.5 Av2, Q5)
// `getNotifications` une, en dos consultas y solo si hace falta, el perfil
// de quien manda cada aviso (avatar y nombre de hoy) y la portada de las
// recomendaciones. Si una falla, los avisos salen igual, sin ellas.
// ============================================================

import { describe, it, expect, vi, beforeEach } from 'vitest'

const ME = '00000000-0000-4000-8000-00000000000a'
const ANA = '00000000-0000-4000-8000-0000000000a1'
const BRUNO = '00000000-0000-4000-8000-0000000000b2'

let rows: unknown[] = []
const queried: { table: string; ids: string[] }[] = []
let fail: Set<string> = new Set()

const people = [{ id: ANA, username: 'ana_nueva', avatar_initials: 'AN', avatar_color: '#123456', avatar_icon: null }]
const media = [{ id: 'movie_603', poster: 'https://image.tmdb.org/t/p/w342/m.jpg' }]

vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({
    from: (table: string) => {
      const q = {
        select: () => q,
        eq: () => q,
        order: () => q,
        limit: async () => ({ data: rows, error: null }),
        in: async (_col: string, ids: string[]) => {
          queried.push({ table, ids })
          if (fail.has(table)) return { data: null, error: { code: 'XX000' } }
          const src = table === 'users' ? people : media
          return { data: src.filter((r) => ids.includes(r.id)), error: null }
        },
      }
      return q
    },
    rpc: vi.fn(async () => ({ data: false, error: null })),
  }),
}))
vi.mock('@/lib/logger', () => ({ createLogger: () => ({ error: vi.fn(), warn: vi.fn(), info: vi.fn() }) }))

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
  queried.length = 0
  fail = new Set()
  rows = [
    row('n1', 'recommendation', { fromUserId: ANA, fromUsername: 'ana_vieja', mediaId: 'movie_603', mediaTitle: 'Matrix' }),
    row('n2', 'list_invite', { fromUserId: ANA, fromUsername: 'ana_vieja', listId: 'l1', listName: 'Pelis' }),
    row('n3', 'invite_accepted', { userId: BRUNO, fromUsername: 'bruno' }),
    row('n4', 'recommendation', { fromUserId: 'no-es-uuid', mediaId: 'tv_1' }),
  ]
})

describe('getNotifications · persona y portada (Q5)', () => {
  it('une perfiles y portadas en dos consultas, sin repetir ids', async () => {
    const list = await getNotifications(ME, { withPeople: true })
    expect(queried).toEqual([
      { table: 'users', ids: [ANA, BRUNO] },
      { table: 'media', ids: ['movie_603', 'tv_1'] },
    ])
    const n1 = list.find((n) => n.id === 'n1')!
    expect(n1.person).toEqual({ username: 'ana_nueva', avatarInitials: 'AN', avatarColor: '#123456', avatarIcon: null })
    expect(n1.poster).toBe('https://image.tmdb.org/t/p/w342/m.jpg')
    // La invitación a lista no lleva portada; la cuenta que ya no existe, sin persona.
    expect(list.find((n) => n.id === 'n2')!.poster).toBeNull()
    expect(list.find((n) => n.id === 'n3')!.person).toBeNull()
    expect(list.find((n) => n.id === 'n4')!.person).toBeNull()
  })

  it('si falla una consulta, los avisos salen igual, sin lo que falta', async () => {
    fail = new Set(['users'])
    const list = await getNotifications(ME, { withPeople: true })
    expect(list.map((n) => n.id)).toEqual(['n1', 'n2', 'n3', 'n4'])
    expect(list[0].person).toBeNull()
    expect(list[0].poster).toBe('https://image.tmdb.org/t/p/w342/m.jpg')
  })

  it('sin nadie ni nada que buscar, ninguna consulta de más', async () => {
    rows = [row('n5', 'invite_accepted', { fromUsername: 'x' })]
    await getNotifications(ME, { withPeople: true })
    expect(queried).toEqual([])
  })

  it('sin `withPeople` (la página de hoy), ninguna consulta de más', async () => {
    const list = await getNotifications(ME)
    expect(queried).toEqual([])
    expect(list[0].person).toBeUndefined()
  })
})
