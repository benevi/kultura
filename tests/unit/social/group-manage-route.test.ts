// ============================================================
// KULTURA — Gestión del grupo (fase 8.5 G6)
// PATCH /api/groups/[id] (editar), DELETE /api/groups/[id] (borrar) y
// DELETE /api/groups/[id]/bans/[userId] (quitar un veto): solo el dueño;
// 404 si el grupo no se ve o el id no es uuid; la RLS como segunda llave.
// ============================================================

import { describe, it, expect, vi, beforeEach } from 'vitest'
import { groupUpdateResultSchema } from '@/lib/api/contracts/groups'

const GROUP_ID = '11111111-1111-4111-8111-111111111111'
const OWNER = '22222222-2222-4222-8222-222222222222'
const OTHER = '33333333-3333-4333-8333-333333333333'
const BANNED = '44444444-4444-4444-8444-444444444444'

const ROW = {
  id: GROUP_ID,
  owner_id: OWNER,
  name: 'Club de cine',
  description: 'Una al mes',
  cover_color: '#E82020',
  icon: null,
  is_public: true,
  created_at: '2026-11-01T10:00:00Z',
}

const mockGetUser = vi.fn()
/** Lo que contesta cada operación: `groups.read`, `groups.update`, `groups.delete`, `group_bans.delete`. */
const answers: Record<string, unknown> = {}
const calls: unknown[][] = []

function builder(table: string) {
  let op = 'read'
  const q: Record<string, unknown> = {}
  const result = () => Promise.resolve(answers[`${table}.${op}`] ?? { data: null, error: null })
  Object.assign(q, {
    select: (...a: unknown[]) => (calls.push([table, op, 'select', ...a]), q),
    update: (...a: unknown[]) => ((op = 'update'), calls.push([table, op, ...a]), q),
    delete: (...a: unknown[]) => ((op = 'delete'), calls.push([table, op, ...a]), q),
    eq: (...a: unknown[]) => (calls.push([table, op, 'eq', ...a]), q),
    maybeSingle: () => result(),
    then: (res: (v: unknown) => unknown, rej: (e: unknown) => unknown) => result().then(res, rej),
  })
  return q
}

vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({ auth: { getUser: mockGetUser }, from: (t: string) => builder(t) }),
}))
vi.mock('@/lib/rate-limit', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/rate-limit')>()),
  checkRateLimitDistributed: async () => ({ allowed: true, retryAfterSeconds: 0 }),
}))

import { PATCH, DELETE } from '@/app/api/groups/[id]/route'
import { DELETE as UNBAN } from '@/app/api/groups/[id]/bans/[userId]/route'

const BODY = { name: '  Club de series ', description: '', is_public: false, icon: null }
const patch = (body: unknown = BODY) =>
  new Request(`http://localhost/api/groups/${GROUP_ID}`, {
    method: 'PATCH',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  })
const del = () => new Request(`http://localhost/api/groups/${GROUP_ID}`, { method: 'DELETE' })
const ctx = (id = GROUP_ID) => ({ params: Promise.resolve({ id }) })
const banCtx = (userId = BANNED, id = GROUP_ID) => ({ params: Promise.resolve({ id, userId }) })

beforeEach(() => {
  vi.clearAllMocks()
  calls.length = 0
  for (const k of Object.keys(answers)) delete answers[k]
  mockGetUser.mockResolvedValue({ data: { user: { id: OWNER } }, error: null })
  answers['groups.read'] = { data: ROW, error: null }
})

describe('PATCH /api/groups/[id]', () => {
  it('el dueño edita: se guarda recortado, descripción vacía = null, y vuelve el grupo', async () => {
    answers['groups.update'] = { data: { ...ROW, name: 'Club de series', description: null, is_public: false }, error: null }
    const res = await PATCH(patch(), ctx())
    expect(res.status).toBe(200)
    const group = groupUpdateResultSchema.parse((await res.json()).data)
    expect(group).toMatchObject({ name: 'Club de series', description: null, isPublic: false, memberRole: 'owner' })
    expect(calls).toContainEqual(['groups', 'update', { name: 'Club de series', description: null, is_public: false, icon: null }])
    expect(calls).toContainEqual(['groups', 'update', 'eq', 'id', GROUP_ID])
  })

  it('401 sin sesión; 404 con id que no es uuid o grupo que no se ve; 403 si no es el dueño', async () => {
    mockGetUser.mockResolvedValueOnce({ data: { user: null }, error: null })
    expect((await PATCH(patch(), ctx())).status).toBe(401)
    expect((await PATCH(patch(), ctx('x'))).status).toBe(404)
    answers['groups.read'] = { data: null, error: null }
    expect((await PATCH(patch(), ctx())).status).toBe(404)
    answers['groups.read'] = { data: ROW, error: null }
    mockGetUser.mockResolvedValue({ data: { user: { id: OTHER } }, error: null })
    expect((await PATCH(patch(), ctx())).status).toBe(403)
    expect(calls.some((c) => c[1] === 'update')).toBe(false)
  })

  it('400 con un nombre corto o largo, una descripción larga, un icono raro, un campo de más o sin todos', async () => {
    for (const body of [
      { ...BODY, name: 'a' },
      { ...BODY, name: 'x'.repeat(61) },
      { ...BODY, description: 'x'.repeat(201) },
      { ...BODY, icon: 'no-existe' },
      { ...BODY, owner_id: OTHER },
      { name: 'Club' },
    ]) {
      expect((await PATCH(patch(body), ctx())).status).toBe(400)
    }
    expect(calls.some((c) => c[1] === 'update')).toBe(false)
  })

  it('si la RLS no deja (0 filas), 403; si falla, 500', async () => {
    answers['groups.update'] = { data: null, error: null }
    expect((await PATCH(patch(), ctx())).status).toBe(403)
    answers['groups.update'] = { data: null, error: { code: '08006', message: 'x' } }
    expect((await PATCH(patch(), ctx())).status).toBe(500)
  })
})

describe('DELETE /api/groups/[id]', () => {
  it('el dueño borra el grupo', async () => {
    answers['groups.delete'] = { data: [{ id: GROUP_ID }], error: null }
    const res = await DELETE(del(), ctx())
    expect(res.status).toBe(200)
    expect(calls).toContainEqual(['groups', 'delete', 'eq', 'id', GROUP_ID])
  })

  it('403 si no es el dueño (sin intentar borrar); 404 si no se ve; 403 si la RLS no borra; 500 si falla', async () => {
    mockGetUser.mockResolvedValue({ data: { user: { id: OTHER } }, error: null })
    expect((await DELETE(del(), ctx())).status).toBe(403)
    expect(calls.some((c) => c[1] === 'delete')).toBe(false)
    mockGetUser.mockResolvedValue({ data: { user: { id: OWNER } }, error: null })
    expect((await DELETE(del(), ctx('x'))).status).toBe(404)
    answers['groups.read'] = { data: null, error: null }
    expect((await DELETE(del(), ctx())).status).toBe(404)
    answers['groups.read'] = { data: ROW, error: null }
    answers['groups.delete'] = { data: [], error: null }
    expect((await DELETE(del(), ctx())).status).toBe(403)
    answers['groups.delete'] = { data: null, error: { code: '08006', message: 'x' } }
    expect((await DELETE(del(), ctx())).status).toBe(500)
  })
})

describe('DELETE /api/groups/[id]/bans/[userId]', () => {
  it('el dueño quita el veto', async () => {
    answers['group_bans.delete'] = { data: [{ user_id: BANNED }], error: null }
    const res = await UNBAN(del(), banCtx())
    expect(res.status).toBe(200)
    expect(calls).toContainEqual(['group_bans', 'delete', 'eq', 'group_id', GROUP_ID])
    expect(calls).toContainEqual(['group_bans', 'delete', 'eq', 'user_id', BANNED])
  })

  it('404 sin veto o con ids que no son uuid; 403 si no es el dueño; 500 si falla', async () => {
    answers['group_bans.delete'] = { data: [], error: null }
    const none = await UNBAN(del(), banCtx())
    expect(none.status).toBe(404)
    expect((await none.json()).error.message).toBe('not_banned')
    expect((await UNBAN(del(), banCtx('x'))).status).toBe(404)
    expect((await UNBAN(del(), banCtx(BANNED, 'x'))).status).toBe(404)
    mockGetUser.mockResolvedValue({ data: { user: { id: OTHER } }, error: null })
    expect((await UNBAN(del(), banCtx())).status).toBe(403)
    mockGetUser.mockResolvedValue({ data: { user: { id: OWNER } }, error: null })
    answers['group_bans.delete'] = { data: null, error: { code: '08006', message: 'x' } }
    expect((await UNBAN(del(), banCtx())).status).toBe(500)
  })
})
