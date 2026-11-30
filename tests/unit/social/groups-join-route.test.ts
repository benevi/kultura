// ============================================================
// KULTURA — Route Handler /api/groups/[id]/join unit tests
// Verifica auth, join (insert role='member') y leave.
// Contrato: { data: { joined } } / { error: { code, message? } }.
// ============================================================

import { describe, it, expect, vi, beforeEach } from 'vitest'
import { joinResultSchema, GROUP_ERRORS } from '@/lib/api/contracts/groups'

// ── Helpers ───────────────────────────────────────────────────────────────────

const GROUP_ID = '11111111-1111-4111-8111-111111111111'

/** Sin `body`: cliente viejo (alterna). Con `body`: se manda tal cual. */
function makeRequest(body?: unknown): Request {
  return new Request(`http://localhost/api/groups/${GROUP_ID}/join`, {
    method: 'POST',
    ...(body === undefined
      ? {}
      : { body: typeof body === 'string' ? body : JSON.stringify(body), headers: { 'Content-Type': 'application/json' } }),
  })
}

function leaveDeleteMock() {
  const eqUser = vi.fn().mockResolvedValue({ error: null })
  mockDelete.mockReturnValue({ eq: vi.fn().mockReturnValue({ eq: eqUser }) })
  return eqUser
}

function makeContext(id = GROUP_ID) {
  return { params: Promise.resolve({ id }) }
}

// ── Mock factories ─────────────────────────────────────────────────────────────

const mockGetUser = vi.fn()
const mockInsert = vi.fn()
const mockDelete = vi.fn()
const mockGetGroupById = vi.fn()
const mockGetMemberRole = vi.fn()

function buildSupabaseMock() {
  return {
    auth: { getUser: mockGetUser },
    from: vi.fn(() => ({
      insert: mockInsert,
      delete: mockDelete,
    })),
  }
}

vi.mock('@/lib/supabase/server', () => ({
  createClient: () => buildSupabaseMock(),
}))

vi.mock('@/lib/rate-limit', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/rate-limit')>()),
  checkRateLimitDistributed: async () => ({ allowed: true, retryAfterSeconds: 0 }),
}))

vi.mock('@/lib/social/groups', () => ({
  getGroupById: (...args: unknown[]) => mockGetGroupById(...args),
  getMemberRole: (...args: unknown[]) => mockGetMemberRole(...args),
}))

// ── Fixtures ──────────────────────────────────────────────────────────────────

const AUTH_USER = { id: '22222222-2222-4222-8222-222222222222' }
const GROUP = { id: GROUP_ID, name: 'Film Club', owner_id: '33333333-3333-4333-8333-333333333333' }

// ── POST /api/groups/[id]/join ──────────────────────────────────────────────────

describe('POST /api/groups/[id]/join', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('returns 401 if not authenticated', async () => {
    mockGetUser.mockResolvedValue({ data: { user: null }, error: null })

    const { POST } = await import('@/app/api/groups/[id]/join/route')
    const res = await POST(makeRequest() as never, makeContext())
    expect(res.status).toBe(401)
    expect((await res.json()).error.code).toBe('unauthenticated')
  })

  it('returns 404 if group does not exist', async () => {
    mockGetUser.mockResolvedValue({ data: { user: AUTH_USER }, error: null })
    mockGetGroupById.mockResolvedValue(null)

    const { POST } = await import('@/app/api/groups/[id]/join/route')
    const res = await POST(makeRequest() as never, makeContext())
    expect(res.status).toBe(404)
    expect((await res.json()).error.code).toBe('not_found')
  })

  it('returns 404 if the id is not a uuid (no DB access)', async () => {
    mockGetUser.mockResolvedValue({ data: { user: AUTH_USER }, error: null })

    const { POST } = await import('@/app/api/groups/[id]/join/route')
    const res = await POST(makeRequest() as never, makeContext('not-a-uuid'))
    expect(res.status).toBe(404)
    expect((await res.json()).error.code).toBe('not_found')
    expect(mockGetGroupById).not.toHaveBeenCalled()
  })

  it('joins as member: inserts user_id=auth.uid() role=member and returns 201', async () => {
    mockGetUser.mockResolvedValue({ data: { user: AUTH_USER }, error: null })
    mockGetGroupById.mockResolvedValue(GROUP)
    mockGetMemberRole.mockResolvedValue(null) // not yet a member
    mockInsert.mockResolvedValue({ error: null })

    const { POST } = await import('@/app/api/groups/[id]/join/route')
    const res = await POST(makeRequest() as never, makeContext())

    expect(res.status).toBe(201)
    const body = await res.json()
    expect(joinResultSchema.parse(body.data).joined).toBe(true)

    // payload must satisfy the RLS WITH CHECK: user_id = auth.uid() AND role = 'member'
    expect(mockInsert).toHaveBeenCalledWith({
      group_id: GROUP_ID,
      user_id: AUTH_USER.id,
      role: 'member',
    })
  })

  it('owner cannot leave: returns 403 owner_cannot_leave', async () => {
    mockGetUser.mockResolvedValue({ data: { user: AUTH_USER }, error: null })
    mockGetGroupById.mockResolvedValue(GROUP)
    mockGetMemberRole.mockResolvedValue('owner')

    const { POST } = await import('@/app/api/groups/[id]/join/route')
    const res = await POST(makeRequest() as never, makeContext())
    expect(res.status).toBe(403)
    const body = await res.json()
    expect(body.error).toEqual({ code: 'forbidden', message: GROUP_ERRORS.ownerCannotLeave })
  })

  it('member leaves: deletes own row and returns joined=false', async () => {
    mockGetUser.mockResolvedValue({ data: { user: AUTH_USER }, error: null })
    mockGetGroupById.mockResolvedValue(GROUP)
    mockGetMemberRole.mockResolvedValue('member')
    mockDelete.mockReturnValue({
      eq: vi.fn().mockReturnValue({
        eq: vi.fn().mockResolvedValue({ error: null }),
      }),
    })

    const { POST } = await import('@/app/api/groups/[id]/join/route')
    const res = await POST(makeRequest() as never, makeContext())
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(joinResultSchema.parse(body.data).joined).toBe(false)
  })

  // ── G0c: acción explícita ──────────────────────────────────────────────────

  describe('con { action } (G0c)', () => {
    beforeEach(() => {
      mockGetUser.mockResolvedValue({ data: { user: AUTH_USER }, error: null })
      mockGetGroupById.mockResolvedValue(GROUP)
    })

    it('join sin ser miembro: entra (201)', async () => {
      mockGetMemberRole.mockResolvedValue(null)
      mockInsert.mockResolvedValue({ error: null })
      const { POST } = await import('@/app/api/groups/[id]/join/route')
      const res = await POST(makeRequest({ action: 'join' }) as never, makeContext())
      expect(res.status).toBe(201)
      expect(joinResultSchema.parse((await res.json()).data)).toEqual({ joined: true })
      expect(mockInsert).toHaveBeenCalledTimes(1)
    })

    it('join siendo ya miembro (página desfasada): no sale, 200 joined=true', async () => {
      mockGetMemberRole.mockResolvedValue('member')
      const { POST } = await import('@/app/api/groups/[id]/join/route')
      const res = await POST(makeRequest({ action: 'join' }) as never, makeContext())
      expect(res.status).toBe(200)
      expect((await res.json()).data).toEqual({ joined: true })
      expect(mockDelete).not.toHaveBeenCalled()
      expect(mockInsert).not.toHaveBeenCalled()
    })

    it('join siendo dueño: 200 joined=true, sin tocar nada', async () => {
      mockGetMemberRole.mockResolvedValue('owner')
      const { POST } = await import('@/app/api/groups/[id]/join/route')
      const res = await POST(makeRequest({ action: 'join' }) as never, makeContext())
      expect(res.status).toBe(200)
      expect((await res.json()).data).toEqual({ joined: true })
      expect(mockDelete).not.toHaveBeenCalled()
    })

    it('join vetado (RLS 42501): 403 join_not_allowed', async () => {
      mockGetMemberRole.mockResolvedValue(null)
      mockInsert.mockResolvedValue({ error: { code: '42501', message: 'rls' } })
      const { POST } = await import('@/app/api/groups/[id]/join/route')
      const res = await POST(makeRequest({ action: 'join' }) as never, makeContext())
      expect(res.status).toBe(403)
      expect((await res.json()).error).toEqual({ code: 'forbidden', message: GROUP_ERRORS.joinNotAllowed })
    })

    it('leave siendo miembro: borra su fila, 200 joined=false', async () => {
      mockGetMemberRole.mockResolvedValue('member')
      const eqUser = leaveDeleteMock()
      const { POST } = await import('@/app/api/groups/[id]/join/route')
      const res = await POST(makeRequest({ action: 'leave' }) as never, makeContext())
      expect(res.status).toBe(200)
      expect((await res.json()).data).toEqual({ joined: false })
      expect(eqUser).toHaveBeenCalledWith('user_id', AUTH_USER.id)
    })

    it('leave sin ser miembro (doble toque): no entra, 200 joined=false', async () => {
      mockGetMemberRole.mockResolvedValue(null)
      const { POST } = await import('@/app/api/groups/[id]/join/route')
      const res = await POST(makeRequest({ action: 'leave' }) as never, makeContext())
      expect(res.status).toBe(200)
      expect((await res.json()).data).toEqual({ joined: false })
      expect(mockInsert).not.toHaveBeenCalled()
      expect(mockDelete).not.toHaveBeenCalled()
    })

    it('leave siendo dueño: 403 owner_cannot_leave', async () => {
      mockGetMemberRole.mockResolvedValue('owner')
      const { POST } = await import('@/app/api/groups/[id]/join/route')
      const res = await POST(makeRequest({ action: 'leave' }) as never, makeContext())
      expect(res.status).toBe(403)
      expect((await res.json()).error).toEqual({ code: 'forbidden', message: GROUP_ERRORS.ownerCannotLeave })
    })

    it('leave con fallo al borrar: 500 internal', async () => {
      mockGetMemberRole.mockResolvedValue('member')
      mockDelete.mockReturnValue({
        eq: vi.fn().mockReturnValue({ eq: vi.fn().mockResolvedValue({ error: { code: '08006', message: 'x' } }) }),
      })
      const { POST } = await import('@/app/api/groups/[id]/join/route')
      const res = await POST(makeRequest({ action: 'leave' }) as never, makeContext())
      expect(res.status).toBe(500)
      expect((await res.json()).error.code).toBe('internal')
    })

    it('si leer el rol falla: 500 internal, y no alterna (no saca ni mete)', async () => {
      mockGetMemberRole.mockRejectedValue(new Error('Failed to fetch member role: timeout'))
      const { POST } = await import('@/app/api/groups/[id]/join/route')
      for (const body of [{ action: 'join' }, { action: 'leave' }, undefined]) {
        const res = await POST(makeRequest(body) as never, makeContext())
        expect(res.status).toBe(500)
        expect((await res.json()).error.code).toBe('internal')
      }
      expect(mockInsert).not.toHaveBeenCalled()
      expect(mockDelete).not.toHaveBeenCalled()
    })

    it('cuerpo {}: alterna como antes (clientes viejos)', async () => {
      mockGetMemberRole.mockResolvedValue('member')
      leaveDeleteMock()
      const { POST } = await import('@/app/api/groups/[id]/join/route')
      const res = await POST(makeRequest({}) as never, makeContext())
      expect(res.status).toBe(200)
      expect((await res.json()).data).toEqual({ joined: false })
    })

    it('acción desconocida: 400 invalid_input, sin tocar la base', async () => {
      const { POST } = await import('@/app/api/groups/[id]/join/route')
      const res = await POST(makeRequest({ action: 'toggle' }) as never, makeContext())
      expect(res.status).toBe(400)
      expect((await res.json()).error.code).toBe('invalid_input')
      expect(mockGetGroupById).not.toHaveBeenCalled()
    })

    it('JSON roto: 400 invalid_json', async () => {
      const { POST } = await import('@/app/api/groups/[id]/join/route')
      const res = await POST(makeRequest('{action') as never, makeContext())
      expect(res.status).toBe(400)
      expect((await res.json()).error.code).toBe('invalid_json')
    })
  })
})
