// ============================================================
// KULTURA — GET /api/groups/[id]/members (fase 8.5 G5, B6)
// «Ver todos»: una página de miembros, solo para miembros (Q5), sin quien
// tenga un bloqueo con quien mira salvo para el dueño (G0d), y el offset de
// la siguiente (se pide uno de más para saber si hay).
// ============================================================

import { describe, it, expect, vi, beforeEach } from 'vitest'
import { groupMembersPageSchema } from '@/lib/api/contracts/groups'

const GROUP_ID = '11111111-1111-4111-8111-111111111111'
const ME = '22222222-2222-4222-8222-222222222222'
const ANA = '44444444-4444-4444-8444-444444444444'
const BLOCKED = '55555555-5555-4555-8555-555555555555'

const mockGetUser = vi.fn()
const mockRole = vi.fn()
const mockPage = vi.fn()
const mockRpc = vi.fn()
const calls: unknown[][] = []

/** `group_members`: la consulta del rol (maybeSingle) y la de la página (range). */
const query = {
  select: (...a: unknown[]) => (calls.push(['select', ...a]), query),
  eq: (...a: unknown[]) => (calls.push(['eq', ...a]), query),
  order: (...a: unknown[]) => (calls.push(['order', ...a]), query),
  maybeSingle: () => mockRole(),
  range: (...a: unknown[]) => (calls.push(['range', ...a]), mockPage()),
}

vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({
    auth: { getUser: mockGetUser },
    from: vi.fn((table: string) => {
      if (table === 'group_members') return query
      throw new Error(`no se lee ${table}`)
    }),
    rpc: mockRpc,
  }),
}))

vi.mock('@/lib/rate-limit', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/rate-limit')>()),
  checkRateLimitDistributed: async () => ({ allowed: true, retryAfterSeconds: 0 }),
}))

import { GET } from '@/app/api/groups/[id]/members/route'

const row = (userId: string, role: 'owner' | 'member' = 'member') => ({
  group_id: GROUP_ID,
  user_id: userId,
  role,
  joined_at: '2026-11-01T10:00:00Z',
  users: { id: userId, username: `u${userId.slice(0, 4)}`, avatar_color: 'pink', avatar_initials: 'UU' },
})

const req = (qs = '?offset=20&limit=2') => new Request(`http://localhost/api/groups/${GROUP_ID}/members${qs}`)
const ctx = (id = GROUP_ID) => ({ params: Promise.resolve({ id }) })

beforeEach(() => {
  vi.clearAllMocks()
  calls.length = 0
  mockGetUser.mockResolvedValue({ data: { user: { id: ME } }, error: null })
  mockRole.mockResolvedValue({ data: { role: 'member' }, error: null })
  mockRpc.mockImplementation(async (_fn: string, { p_other }: { p_other: string }) => ({ data: p_other === BLOCKED, error: null }))
})

describe('GET /api/groups/[id]/members', () => {
  it('401 sin sesión; 404 con un id que no es uuid; 400 con offset o limit fuera de rango', async () => {
    mockGetUser.mockResolvedValueOnce({ data: { user: null }, error: null })
    expect((await GET(req(), ctx())).status).toBe(401)
    expect((await GET(req(), ctx('x'))).status).toBe(404)
    expect((await GET(req('?offset=-1'), ctx())).status).toBe(400)
    expect((await GET(req('?limit=500'), ctx())).status).toBe(400)
    expect(mockPage).not.toHaveBeenCalled()
  })

  it('quien no es miembro: 403, sin leer la lista (Q5)', async () => {
    mockRole.mockResolvedValue({ data: null, error: null })
    const res = await GET(req(), ctx())
    expect(res.status).toBe(403)
    expect(mockPage).not.toHaveBeenCalled()
  })

  it('una página en orden de llegada (y por id), con uno de más para saber si quedan; sin bloqueados', async () => {
    mockPage.mockResolvedValue({ data: [row(ANA), row(BLOCKED), row(ME)], error: null })
    const res = await GET(req(), ctx())
    expect(res.status).toBe(200)
    const page = groupMembersPageSchema.parse((await res.json()).data)
    expect(page.members.map((m) => m.userId)).toEqual([ANA])
    expect(page.nextOffset).toBe(22)
    expect(calls).toEqual(
      expect.arrayContaining([
        ['order', 'joined_at', { ascending: true }],
        ['order', 'user_id', { ascending: true }],
        ['range', 20, 22],
      ])
    )
  })

  it('el dueño ve también a los bloqueados; la última página no tiene siguiente', async () => {
    mockRole.mockResolvedValue({ data: { role: 'owner' }, error: null })
    mockPage.mockResolvedValue({ data: [row(ANA), row(BLOCKED)], error: null })
    const page = groupMembersPageSchema.parse((await (await GET(req(), ctx())).json()).data)
    expect(page.members.map((m) => m.userId)).toEqual([ANA, BLOCKED])
    expect(page.nextOffset).toBeNull()
    expect(mockRpc).not.toHaveBeenCalled()
  })

  it('fallo al leer: 500', async () => {
    mockPage.mockResolvedValue({ data: null, error: { code: '08006', message: 'x' } })
    expect((await GET(req(), ctx())).status).toBe(500)
  })
})
