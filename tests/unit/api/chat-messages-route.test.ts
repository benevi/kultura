// ============================================================
// KULTURA — GET /api/chat/[id]: los últimos mensajes (saneamiento 1.3)
// ============================================================

import { describe, it, expect, vi, beforeEach } from 'vitest'
import { NextRequest } from 'next/server'
import { messagesPageSchema } from '@/lib/api/contracts/chat'

vi.mock('@/lib/rate-limit', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/rate-limit')>()
  return { ...actual, checkRateLimitDistributed: async () => ({ allowed: true, retryAfterSeconds: 0 }) }
})

const USER = { id: 'u-1' }
let member: unknown = { user_id: 'u-1' }
let messageRows: { id: string; content: string; sender_id: string; created_at: string }[] = []
const calls: { table: string; method: string; args: unknown[] }[] = []

function chain(table: string, result: () => unknown) {
  const c: Record<string, unknown> = {}
  for (const m of ['select', 'eq', 'lt', 'gt', 'or', 'order', 'limit', 'update']) {
    c[m] = vi.fn((...args: unknown[]) => {
      calls.push({ table, method: m, args })
      return c
    })
  }
  c.maybeSingle = vi.fn(async () => result())
  c.then = (resolve: (v: unknown) => void) => resolve(result())
  return c
}

vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({
    auth: { getUser: async () => ({ data: { user: USER } }) },
    from: (table: string) =>
      table === 'messages'
        ? chain(table, () => ({ data: messageRows, error: null }))
        : chain(table, () => ({ data: member, error: null })),
  }),
}))

/** `n` mensajes en orden DESCENDENTE (como los devuelve la consulta). */
function rowsDesc(n: number) {
  return Array.from({ length: n }, (_, i) => ({
    id: `m${n - i}`,
    content: `hola ${n - i}`,
    sender_id: 'u-1',
    created_at: new Date(Date.UTC(2026, 0, 1, 0, 0, n - i)).toISOString(),
  }))
}

async function get(query = '') {
  const { GET } = await import('@/app/api/chat/[id]/route')
  const res = await GET(new NextRequest(`http://localhost/api/chat/44444444-4444-4444-8444-444444444444${query}`), {
    params: Promise.resolve({ id: '44444444-4444-4444-8444-444444444444' }),
  })
  const body = (await res.json()) as { data?: Record<string, unknown> }
  // Éxito: el contrato de `data`; error: el cuerpo `{ error }` tal cual.
  if (res.ok) messagesPageSchema.parse(body.data)
  return { status: res.status, json: (body.data ?? body) as Record<string, unknown> }
}

describe('GET /api/chat/[id]', () => {
  beforeEach(() => {
    calls.length = 0
    member = { user_id: 'u-1' }
    messageRows = []
  })

  it('pide los más recientes (desc, 101) y los devuelve en orden cronológico', async () => {
    messageRows = rowsDesc(3)
    const { status, json } = await get()
    expect(status).toBe(200)
    const msgCalls = calls.filter((c) => c.table === 'messages')
    expect(msgCalls).toContainEqual({ table: 'messages', method: 'order', args: ['created_at', { ascending: false }] })
    expect(msgCalls).toContainEqual({ table: 'messages', method: 'limit', args: [101] })
    expect((json.messages as { id: string }[]).map((m) => m.id)).toEqual(['m1', 'm2', 'm3'])
    expect(json.hasMore).toBe(false)
  })

  it('con 101 filas: devuelve 100 (los últimos) y hasMore', async () => {
    messageRows = rowsDesc(101)
    const { json } = await get()
    const ids = (json.messages as { id: string }[]).map((m) => m.id)
    expect(ids).toHaveLength(100)
    expect(ids[0]).toBe('m2')
    expect(ids[99]).toBe('m101')
    expect(json.hasMore).toBe(true)
  })

  it('?before= filtra por fecha y no marca la conversación como leída', async () => {
    messageRows = rowsDesc(2)
    const before = '2026-01-01T00:00:50.000Z'
    await get(`?before=${encodeURIComponent(before)}`)
    expect(calls).toContainEqual({ table: 'messages', method: 'lt', args: ['created_at', before] })
    expect(calls.some((c) => c.method === 'update')).toBe(false)
  })

  it('leer no marca como leída (C22: lo hace el cliente con POST /read, una sola escritura)', async () => {
    await get()
    expect(calls.some((c) => c.method === 'update')).toBe(false)
  })

  it('?before=&beforeId= usa el cursor (created_at, id) y desempata por id (C25)', async () => {
    messageRows = rowsDesc(2)
    const before = '2026-01-01T00:00:50.000Z'
    const beforeId = '55555555-5555-4555-8555-555555555555'
    await get(`?before=${encodeURIComponent(before)}&beforeId=${beforeId}`)
    const msgCalls = calls.filter((c) => c.table === 'messages')
    expect(msgCalls).toContainEqual({
      table: 'messages',
      method: 'or',
      args: [`created_at.lt.${before},and(created_at.eq.${before},id.lt.${beforeId})`],
    })
    expect(msgCalls.some((c) => c.method === 'lt')).toBe(false)
    expect(msgCalls).toContainEqual({ table: 'messages', method: 'order', args: ['id', { ascending: false }] })
  })

  it('?after=&afterId= pide los más nuevos en orden cronológico con el cursor (C6)', async () => {
    messageRows = [
      { id: 'n1', content: 'a', sender_id: 'u-2', created_at: '2026-01-01T00:01:00.000Z' },
      { id: 'n2', content: 'b', sender_id: 'u-2', created_at: '2026-01-01T00:02:00.000Z' },
    ]
    const after = '2026-01-01T00:00:50.000Z'
    const afterId = '55555555-5555-4555-8555-555555555555'
    const { status, json } = await get(`?after=${encodeURIComponent(after)}&afterId=${afterId}`)
    expect(status).toBe(200)
    expect((json.messages as { id: string }[]).map((m) => m.id)).toEqual(['n1', 'n2'])
    expect(json.hasMore).toBe(false)
    const msgCalls = calls.filter((c) => c.table === 'messages')
    expect(msgCalls).toContainEqual({
      table: 'messages',
      method: 'or',
      args: [`created_at.gt.${after},and(created_at.eq.${after},id.gt.${afterId})`],
    })
    expect(msgCalls).toContainEqual({ table: 'messages', method: 'order', args: ['created_at', { ascending: true }] })
    expect(msgCalls).toContainEqual({ table: 'messages', method: 'order', args: ['id', { ascending: true }] })
  })

  it('?after= sin afterId, afterId sin after o con before → 400', async () => {
    const at = encodeURIComponent('2026-01-01T00:00:50.000Z')
    const id = '55555555-5555-4555-8555-555555555555'
    expect((await get(`?after=${at}`)).status).toBe(400)
    expect((await get(`?afterId=${id}`)).status).toBe(400)
    expect((await get(`?after=${at}&afterId=${id}&before=${at}`)).status).toBe(400)
    expect((await get(`?after=ayer&afterId=${id}`)).status).toBe(400)
  })

  it('?beforeId= sin before o que no es uuid → 400', async () => {
    expect((await get('?beforeId=55555555-5555-4555-8555-555555555555')).status).toBe(400)
    expect((await get(`?before=${encodeURIComponent('2026-01-01T00:00:50.000Z')}&beforeId=abc`)).status).toBe(400)
  })

  it('?before= inválido → 400', async () => {
    const { status } = await get('?before=ayer')
    expect(status).toBe(400)
  })

  it('sin ser miembro → 403', async () => {
    member = null
    const { status } = await get()
    expect(status).toBe(403)
  })
})
