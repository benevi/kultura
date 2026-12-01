// ============================================================
// KULTURA — GET /api/groups/[id]/posts?before= (fase 8.5 G4, B14)
// «Ver anteriores»: la página anterior al cursor, sin las de autores con
// bloqueo (G0d), y el cursor siguiente calculado antes de quitarlas.
// ============================================================

import { describe, it, expect, vi, beforeEach } from 'vitest'
import { groupPostsPageSchema } from '@/lib/api/contracts/groups'
import { GROUP_FEED_PAGE } from '@/lib/social/groups'

const GROUP_ID = '11111111-1111-4111-8111-111111111111'
const ME = '22222222-2222-4222-8222-222222222222'
const ANA = '44444444-4444-4444-8444-444444444444'
const BLOCKED = '55555555-5555-4555-8555-555555555555'
const BEFORE = '2026-11-30T10:00:00.000Z'

const mockGetUser = vi.fn()
const mockPage = vi.fn()
const mockRpc = vi.fn()
const calls: unknown[][] = []

const query = {
  select: (...a: unknown[]) => (calls.push(['select', ...a]), query),
  eq: (...a: unknown[]) => (calls.push(['eq', ...a]), query),
  lt: (...a: unknown[]) => (calls.push(['lt', ...a]), query),
  order: (...a: unknown[]) => (calls.push(['order', ...a]), query),
  limit: (n: number) => (calls.push(['limit', n]), mockPage()),
}

vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({
    auth: { getUser: mockGetUser },
    from: vi.fn((table: string) => {
      if (table === 'group_posts') return query
      throw new Error(`no se lee ${table}`)
    }),
    rpc: mockRpc,
  }),
}))

vi.mock('@/lib/rate-limit', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/rate-limit')>()),
  checkRateLimitDistributed: async () => ({ allowed: true, retryAfterSeconds: 0 }),
}))

import { GET } from '@/app/api/groups/[id]/posts/route'

const post = (n: number, userId = ANA) => ({
  id: `p${n}`,
  content: `publicación ${n}`,
  created_at: new Date(Date.parse(BEFORE) - (n + 1) * 60_000).toISOString(),
  user_id: userId,
  users: { username: 'ana', avatar_color: 'pink', avatar_initials: 'AN' },
})

const req = (qs = `?before=${encodeURIComponent(BEFORE)}`) => new Request(`http://localhost/api/groups/${GROUP_ID}/posts${qs}`)
const ctx = (id = GROUP_ID) => ({ params: Promise.resolve({ id }) })

beforeEach(() => {
  vi.clearAllMocks()
  calls.length = 0
  mockGetUser.mockResolvedValue({ data: { user: { id: ME } }, error: null })
  mockRpc.mockImplementation(async (_fn: string, { p_other }: { p_other: string }) => ({ data: p_other === BLOCKED, error: null }))
})

describe('GET /api/groups/[id]/posts?before=', () => {
  it('401 sin sesión', async () => {
    mockGetUser.mockResolvedValue({ data: { user: null }, error: null })
    expect((await GET(req(), ctx())).status).toBe(401)
  })

  it('id que no es uuid: 404; sin `before` o sin fecha: 400; sin leer nada', async () => {
    expect((await GET(req(), ctx('x'))).status).toBe(404)
    expect((await GET(req(''), ctx())).status).toBe(400)
    expect((await GET(req('?before=ayer'), ctx())).status).toBe(400)
    expect(mockPage).not.toHaveBeenCalled()
  })

  it('las anteriores al cursor, de más nueva a más antigua, en páginas de GROUP_FEED_PAGE', async () => {
    mockPage.mockResolvedValue({ data: [post(1), post(2)], error: null })
    const res = await GET(req(), ctx())
    expect(res.status).toBe(200)
    const page = groupPostsPageSchema.parse((await res.json()).data)
    expect(page.posts.map((p) => p.id)).toEqual(['p1', 'p2'])
    expect(page.nextCursor).toBeNull()
    expect(calls).toEqual(
      expect.arrayContaining([
        ['eq', 'group_id', GROUP_ID],
        ['lt', 'created_at', BEFORE],
        ['order', 'created_at', { ascending: false }],
        ['limit', GROUP_FEED_PAGE],
      ])
    )
  })

  it('sin las de un autor con bloqueo; el cursor sale de la página entera', async () => {
    const full = Array.from({ length: GROUP_FEED_PAGE }, (_, i) => post(i, i === GROUP_FEED_PAGE - 1 || i === 3 ? BLOCKED : ANA))
    mockPage.mockResolvedValue({ data: full, error: null })
    const page = groupPostsPageSchema.parse((await (await GET(req(), ctx())).json()).data)
    expect(page.posts).toHaveLength(GROUP_FEED_PAGE - 2)
    expect(page.posts.some((p) => p.user_id === BLOCKED)).toBe(false)
    expect(page.nextCursor).toBe(full[GROUP_FEED_PAGE - 1].created_at)
  })

  it('las propias no preguntan por bloqueos', async () => {
    mockPage.mockResolvedValue({ data: [post(1, ME)], error: null })
    expect((await GET(req(), ctx())).status).toBe(200)
    expect(mockRpc).not.toHaveBeenCalled()
  })

  it('fallo al leer: 500', async () => {
    mockPage.mockResolvedValue({ data: null, error: { code: '08006', message: 'x' } })
    expect((await GET(req(), ctx())).status).toBe(500)
  })
})
