// ============================================================
// KULTURA — GET /api/groups/[id]/posts/[postId] (fase 8.5 G0d)
// El muro pide aquí cada publicación nueva del tiempo real: con un bloqueo
// con el autor (o si no se puede saber), 404, como si no existiera.
// ============================================================

import { describe, it, expect, vi, beforeEach } from 'vitest'
import { groupPostResultSchema } from '@/lib/api/contracts/groups'

const GROUP_ID = '11111111-1111-4111-8111-111111111111'
const POST_ID = '33333333-3333-4333-8333-333333333333'
const ME = '22222222-2222-4222-8222-222222222222'
const OTHER = '44444444-4444-4444-8444-444444444444'

const mockGetUser = vi.fn()
const mockPost = vi.fn()
const mockRpc = vi.fn()
const eqCalls: [string, string][] = []

const postQuery = {
  select: () => postQuery,
  eq: (col: string, val: string) => {
    eqCalls.push([col, val])
    return postQuery
  },
  maybeSingle: () => mockPost(),
}

vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({
    auth: { getUser: mockGetUser },
    from: vi.fn((table: string) => {
      if (table === 'group_posts') return postQuery
      throw new Error(`no se lee ${table}`)
    }),
    rpc: mockRpc,
  }),
}))

vi.mock('@/lib/rate-limit', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/rate-limit')>()),
  checkRateLimitDistributed: async () => ({ allowed: true, retryAfterSeconds: 0 }),
}))

import { GET } from '@/app/api/groups/[id]/posts/[postId]/route'

const row = (userId: string) => ({
  id: POST_ID,
  content: 'hola',
  created_at: '2026-11-30T10:00:00Z',
  user_id: userId,
  users: { username: 'ana', avatar_color: 'pink', avatar_initials: 'AN' },
})

const req = () => new Request(`http://localhost/api/groups/${GROUP_ID}/posts/${POST_ID}`)
const ctx = (id = GROUP_ID, postId = POST_ID) => ({ params: Promise.resolve({ id, postId }) })

beforeEach(() => {
  vi.clearAllMocks()
  eqCalls.length = 0
  mockGetUser.mockResolvedValue({ data: { user: { id: ME } }, error: null })
  mockRpc.mockResolvedValue({ data: false, error: null })
})

describe('GET /api/groups/[id]/posts/[postId]', () => {
  it('401 sin sesión', async () => {
    mockGetUser.mockResolvedValue({ data: { user: null }, error: null })
    expect((await GET(req(), ctx())).status).toBe(401)
  })

  it('id que no es uuid: 404 sin leer nada', async () => {
    expect((await GET(req(), ctx('x', POST_ID))).status).toBe(404)
    expect((await GET(req(), ctx(GROUP_ID, 'y'))).status).toBe(404)
    expect(mockPost).not.toHaveBeenCalled()
  })

  it('sin bloqueo: la publicación con su autor, filtrada por grupo', async () => {
    mockPost.mockResolvedValue({ data: row(OTHER), error: null })
    const res = await GET(req(), ctx())
    expect(res.status).toBe(200)
    expect(groupPostResultSchema.parse((await res.json()).data).user_id).toBe(OTHER)
    expect(eqCalls).toEqual([
      ['id', POST_ID],
      ['group_id', GROUP_ID],
    ])
    expect(mockRpc).toHaveBeenCalledWith('has_block_with', { p_other: OTHER })
  })

  it('con bloqueo con el autor: 404', async () => {
    mockPost.mockResolvedValue({ data: row(OTHER), error: null })
    mockRpc.mockResolvedValue({ data: true, error: null })
    const res = await GET(req(), ctx())
    expect(res.status).toBe(404)
    expect((await res.json()).error.code).toBe('not_found')
  })

  it('si no se puede saber si hay bloqueo: 404', async () => {
    mockPost.mockResolvedValue({ data: row(OTHER), error: null })
    mockRpc.mockResolvedValue({ data: null, error: { message: 'boom' } })
    expect((await GET(req(), ctx())).status).toBe(404)
  })

  it('la propia: sin preguntar por bloqueos', async () => {
    mockPost.mockResolvedValue({ data: row(ME), error: null })
    expect((await GET(req(), ctx())).status).toBe(200)
    expect(mockRpc).not.toHaveBeenCalled()
  })

  it('no existe o la RLS no la deja leer: 404', async () => {
    mockPost.mockResolvedValue({ data: null, error: null })
    expect((await GET(req(), ctx())).status).toBe(404)
  })

  it('fallo al leer: 500', async () => {
    mockPost.mockResolvedValue({ data: null, error: { code: '08006', message: 'x' } })
    expect((await GET(req(), ctx())).status).toBe(500)
  })
})
