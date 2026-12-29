// ============================================================
// KULTURA — Route Handler /api/account/import unit tests
//
// El export existía pero no la vuelta: el fichero que el usuario se descarga
// "para no perder sus datos" no servía para recuperarlos.
// ============================================================

import { describe, it, expect, vi, beforeEach } from 'vitest'
import { kulturaImportResultSchema } from '@/lib/api/contracts/account'

const mockGetUser = vi.fn()

/** Registra los upserts/inserts por tabla para poder afirmar sobre ellos. */
const writes: Record<string, unknown[][]> = {}
const listRows: Array<{ id: string; name: string }> = []
const knownMediaIds: string[] = []
/** Saneamiento 1.4: errores a devolver, por orden, en cada upsert de user_media. */
const libraryUpsertErrors: Array<{ message: string } | null> = []
/** Error de cada insert de list_items (null = bien). */
let listItemsInsertError: { message: string } | null = null
/** Tamaño de cada `.in()` (para comprobar los lotes). */
const inSizes: number[] = []

function tableStub(table: string) {
  const record = (op: string, payload: unknown) => {
    writes[`${table}.${op}`] = writes[`${table}.${op}`] ?? []
    writes[`${table}.${op}`].push([payload])
  }

  return {
    upsert: vi.fn(async (payload: unknown) => {
      record('upsert', payload)
      return { error: table === 'user_media' ? (libraryUpsertErrors.shift() ?? null) : null }
    }),
    insert: vi.fn((payload: unknown) => {
      record('insert', payload)
      return {
        select: vi.fn(() => ({
          single: vi.fn(async () => ({ data: { id: 'new-list-id' }, error: null })),
        })),
        // list_items: insert sin .select() → se espera la promesa directamente.
        then: (resolve: (v: unknown) => unknown) =>
          resolve({ error: table === 'list_items' ? listItemsInsertError : null }),
      }
    }),
    select: vi.fn(() => ({
      eq: vi.fn(() =>
        Object.assign(Promise.resolve({ data: table === 'lists' ? listRows : [], error: null }), {
          // Lo que ya hay en la biblioteca: nada, salvo que un test diga otra cosa.
          in: vi.fn(async () => ({ data: [], error: null })),
        })
      ),
      in: vi.fn(async (_col: string, ids: string[]) => {
        inSizes.push(ids.length)
        return { data: knownMediaIds.filter((id) => ids.includes(id)).map((id) => ({ id })), error: null }
      }),
    })),
  }
}

vi.mock('@/lib/supabase/server', () => ({
  createClient: () => ({
    auth: { getUser: mockGetUser },
    from: vi.fn((table: string) => tableStub(table)),
  }),
}))

// Rate limit (distribuido): por defecto permitido; un test lo fuerza a bloquear.
const { mockCheckRateLimit } = vi.hoisted(() => ({
  mockCheckRateLimit: vi.fn<(key: string, opts: unknown) => Promise<{ allowed: boolean; retryAfterSeconds: number }>>(
    async () => ({ allowed: true, retryAfterSeconds: 0 })
  ),
}))
vi.mock('@/lib/rate-limit', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/rate-limit')>()),
  checkRateLimitDistributed: mockCheckRateLimit,
}))

const mockInvalidateRec = vi.fn()
const mockInvalidateMatch = vi.fn()
vi.mock('@/lib/claude/recommendations', () => ({ invalidateRecCache: mockInvalidateRec }))
vi.mock('@/lib/recommendations/match-score', () => ({
  invalidateMatchScoreCache: mockInvalidateMatch,
}))

// El catálogo `media` lo garantiza el servidor (SEG-2); su lógica se prueba
// en tests/unit/media. Por defecto, todo título del fichero está disponible.
const mockEnsureMediaRows = vi.fn(async (ids: string[]) => ({
  available: new Set(ids),
  unresolved: [] as string[],
}))
vi.mock('@/lib/media/upsert-from-provider', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/media/upsert-from-provider')>()),
  ensureMediaRows: (ids: string[]) => mockEnsureMediaRows(ids),
}))

const AUTH_USER = { id: 'user-001', email: 'user@example.com' }

function req(body: unknown): Request {
  return new Request('http://localhost/api/account/import', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  })
}

async function post(body: unknown) {
  const { POST } = await import('@/app/api/account/import/route')
  return POST(req(body))
}

/** `data` de una respuesta 200, validado con el contrato. */
async function data(res: Response) {
  expect(res.status).toBe(200)
  return kulturaImportResultSchema.parse((await res.json()).data)
}

const ENTRY = {
  mediaId: 'movie_550',
  status: 'completed',
  score: 5,
  watchedAt: '2026-01-01',
  title: 'Fight Club',
  poster: 'https://img/fc.jpg',
  year: 1999,
}

describe('POST /api/account/import', () => {
  beforeEach(() => {
    libraryUpsertErrors.length = 0
    listItemsInsertError = null
    inSizes.length = 0
    vi.clearAllMocks()
    for (const key of Object.keys(writes)) delete writes[key]
    listRows.length = 0
    knownMediaIds.length = 0
    mockCheckRateLimit.mockResolvedValue({ allowed: true, retryAfterSeconds: 0 })
    mockGetUser.mockResolvedValue({ data: { user: AUTH_USER }, error: null })
  })

  it('401 si no hay sesión', async () => {
    mockGetUser.mockResolvedValue({ data: { user: null }, error: null })
    const res = await post({ library: [] })
    expect(res.status).toBe(401)
    expect(await res.json()).toEqual({ error: { code: 'unauthenticated' } })
  })

  it('429 cuando se supera el límite', async () => {
    mockCheckRateLimit.mockResolvedValue({ allowed: false, retryAfterSeconds: 30 })
    const res = await post({ library: [] })
    expect(res.status).toBe(429)
    expect(await res.json()).toEqual({ error: { code: 'rate_limited' } })
    expect(mockCheckRateLimit).toHaveBeenCalledWith(`account_import:${AUTH_USER.id}`, expect.anything())
  })

  it('400 si el JSON está corrupto', async () => {
    const res = await post('{ esto no es json')
    expect(res.status).toBe(400)
    expect(await res.json()).toEqual({ error: { code: 'invalid_json' } })
  })

  it('400 si el fichero no es un export de Kultura', async () => {
    const res = await post({ algo: 'otra cosa' })
    expect(res.status).toBe(400)
    expect(await res.json()).toMatchObject({ error: { code: 'invalid_input', field: 'library' } })
  })

  it('garantiza la ficha en el servidor y reconstruye la entrada de biblioteca', async () => {
    const res = await post({ library: [ENTRY] })

    expect((await data(res)).libraryImported).toBe(1)

    // media: nunca con el cliente del usuario ni con el título del fichero.
    expect(mockEnsureMediaRows).toHaveBeenCalledWith(['movie_550'])
    expect(writes['media.upsert']).toBeUndefined()
    expect(writes['user_media.upsert'][0][0]).toEqual([
      {
        user_id: AUTH_USER.id,
        media_id: 'movie_550',
        status: 'completed',
        rating10: 10,
        watched_at: '2026-01-01',
      },
    ])
  })

  it('importa SIEMPRE al usuario autenticado, nunca al del fichero', async () => {
    await post({
      profile: { id: 'otra-persona' },
      library: [{ ...ENTRY, userId: 'otra-persona' }],
    })

    const rows = writes['user_media.upsert'][0][0] as Array<{ user_id: string }>
    expect(rows[0].user_id).toBe(AUTH_USER.id)
  })

  it('descarta entradas inválidas sin tumbar el resto', async () => {
    const res = await post({
      library: [
        ENTRY,
        { mediaId: 'sin-guion-bajo', status: 'completed' }, // formato inválido
        { mediaId: 'movie_1', status: 'inventado' }, // estado inválido
        null,
      ],
    })

    const body = await data(res)
    expect(body.libraryImported).toBe(1)
    expect(body.librarySkipped).toBe(3)
  })

  it('una puntuación fuera de 1-5 se guarda como nula en vez de reventar', async () => {
    await post({ library: [{ ...ENTRY, score: 99 }] })
    const rows = writes['user_media.upsert'][0][0] as Array<{ rating10: number | null; score?: unknown }>
    expect(rows[0].rating10).toBeNull()
    expect(rows[0]).not.toHaveProperty('score')
  })

  it('una entrada repetida en el fichero se importa una sola vez', async () => {
    await post({ library: [ENTRY, { ...ENTRY, status: 'pending' }] })
    const rows = writes['user_media.upsert'][0][0] as Array<{ media_id: string; status: string }>
    // Postgres rechaza un upsert que toca dos veces la misma fila.
    expect(rows).toEqual([expect.objectContaining({ media_id: 'movie_550', status: 'pending' })])
  })

  it('las entradas cuyo título no se pudo resolver se omiten y se cuentan', async () => {
    mockEnsureMediaRows.mockResolvedValueOnce({ available: new Set(['movie_550']), unresolved: ['game_7'] })
    const res = await post({ library: [ENTRY, { mediaId: 'game_7', status: 'pending' }] })
    const body = await data(res)

    expect(body.libraryImported).toBe(1)
    expect(body.libraryUnresolved).toBe(1)
    const rows = writes['user_media.upsert'][0][0] as Array<{ media_id: string }>
    expect(rows.map((r) => r.media_id)).toEqual(['movie_550'])
  })

  it('no recrea una lista que ya existe con ese nombre (idempotente)', async () => {
    listRows.push({ id: 'list-existente', name: 'Pendientes' })

    const res = await post({
      library: [],
      lists: [{ name: 'Pendientes', items: [] }],
    })

    expect((await data(res)).listsImported).toBe(0)
    expect(writes['lists.insert']).toBeUndefined()
  })

  it('crea las listas nuevas con su contenido', async () => {
    knownMediaIds.push('movie_550')

    const res = await post({
      library: [ENTRY],
      lists: [{ name: 'Favoritas', mediaType: 'movie', isCollaborative: false, items: ['movie_550'] }],
    })

    expect((await data(res)).listsImported).toBe(1)
    expect(writes['list_items.insert'][0][0]).toEqual([
      { list_id: 'new-list-id', media_id: 'movie_550', added_by: AUTH_USER.id },
    ])
  })

  it('una lista sin tipo (o con uno raro) se importa como mixta, no se pierde en silencio', async () => {
    const res = await post({
      library: [],
      lists: [{ name: 'Sin tipo', items: [] }, { name: 'Rara', mediaType: 42, items: [] }],
    })

    expect((await data(res)).listsImported).toBe(2)
    const inserted = writes['lists.insert'].map((call) => call[0] as { name: string; media_type: string })
    expect(inserted.map((l) => [l.name, l.media_type])).toEqual([
      ['Sin tipo', 'mixed'],
      ['Rara', 'mixed'],
    ])
  })

  it('omite los items de lista cuyo título no existe (FK inválida)', async () => {
    // knownMediaIds vacío → ninguno está en `media`.
    await post({
      library: [],
      lists: [{ name: 'Favoritas', items: ['movie_999'] }],
    })

    expect(writes['list_items.insert']).toBeUndefined()
  })

  it('no importa amistades: no pueden recrearse unilateralmente', async () => {
    const res = await post({
      library: [],
      friendships: [{ friendshipId: 'f-1' }, { friendshipId: 'f-2' }],
    })

    expect((await data(res)).friendshipsImported).toBe(0)
  })

  it('invalida el perfil de gustos y las recomendaciones tras repoblar la biblioteca', async () => {
    await post({ library: [ENTRY] })

    expect(mockInvalidateMatch).toHaveBeenCalledWith(AUTH_USER.id)
    expect(mockInvalidateRec).toHaveBeenCalledWith(AUTH_USER.id)
  })
})

// Saneamiento 1.4: por lotes, cada error comprobado y lo que no entra, contado.
describe('POST /api/account/import — lotes y errores', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    for (const k of Object.keys(writes)) delete writes[k]
    listRows.length = 0
    knownMediaIds.length = 0
    libraryUpsertErrors.length = 0
    listItemsInsertError = null
    inSizes.length = 0
    mockCheckRateLimit.mockResolvedValue({ allowed: true, retryAfterSeconds: 0 })
    mockGetUser.mockResolvedValue({ data: { user: AUTH_USER }, error: null })
  })

  const many = (n: number) =>
    Array.from({ length: n }, (_, i) => ({ mediaId: `movie_${i + 1}`, status: 'completed' }))

  it('la biblioteca va en lotes de 200', async () => {
    const res = await post({ library: many(450) })
    const imported = await data(res)
    const batches = writes['user_media.upsert'].map(([rows]) => (rows as unknown[]).length)
    expect(batches).toEqual([200, 200, 50])
    expect(imported.libraryImported).toBe(450)
  })

  it('un lote que falla se cuenta (con sus ids) y los demás se guardan', async () => {
    libraryUpsertErrors.push(null, { message: 'boom' }, null)
    const res = await post({ library: many(450) })
    const body = await data(res)
    expect(body.libraryImported).toBe(250)
    expect(body.libraryFailed).toBe(200)
    expect(body.libraryFailedIds).toHaveLength(200)
    expect(body.libraryFailedIds[0]).toBe('movie_201')
  })

  it('si fallan todos los lotes es un 500, no «0 importados»', async () => {
    libraryUpsertErrors.push({ message: 'boom' })
    const res = await post({ library: many(3) })
    expect(res.status).toBe(500)
    expect((await res.json()).error.code).toBe('internal')
  })

  it('los ids de una lista se buscan en lotes de 200 y un insert fallido se cuenta', async () => {
    const items = many(450).map((e) => e.mediaId)
    knownMediaIds.push(...items)
    listItemsInsertError = { message: 'boom' }
    const res = await post({ library: [], lists: [{ name: 'Grande', mediaType: 'movie', items }] })
    const body = await data(res)
    expect(inSizes).toEqual([200, 200, 50])
    expect(body.listsImported).toBe(1)
    expect(body.listItemsFailed).toBe(450)
  })

  it('un cuerpo de más de 20 MB → 413 sin tocar la base', async () => {
    const { POST } = await import('@/app/api/account/import/route')
    const big = new Request('http://localhost/api/account/import', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Content-Length': String(21 * 1024 * 1024) },
      body: '{}',
    })
    const res = await POST(big)
    expect(res.status).toBe(413)
    expect(await res.json()).toEqual({ error: { code: 'payload_too_large' } })
    expect(writes['user_media.upsert']).toBeUndefined()
  })
})
