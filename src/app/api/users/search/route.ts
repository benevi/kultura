// ============================================================
// KULTURA — GET /api/users/search?q=username
// Busca usuarios por username (solo autenticados).
//
// Respuesta: `{ data: UserSearchResult[] }` o `{ error: { code } }`
// (saneamiento 7 y 9). Con menos de 2 caracteres, `{ data: [] }`.
//
// Fase 8.5 AM0a: con un bloqueo en CUALQUIER sentido entre quien busca y
// otra persona, esa persona no sale (como `/u`, #320). Se pregunta a la base
// con `has_block_with` (solo dice si hay bloqueo, no quién bloqueó); ante un
// error, cuenta como bloqueo y no sale.
// ============================================================

import type { SupabaseClient } from '@supabase/supabase-js'
import { LIMITS } from '@/lib/rate-limit'
import { apiError, ok, rateLimit, requireUser } from '@/lib/api/route'
import { escapeLikePattern } from '@/lib/utils/escape-like'
import { hasBlockWith } from '@/lib/social/block-check'
import { createLogger } from '@/lib/logger'

const log = createLogger('users/search')

/** Longitud máxima de la consulta (un nombre de usuario no pasa de 30). */
const MAX_QUERY_LENGTH = 40
/** Resultados que se devuelven, como mucho. */
const USER_SEARCH_LIMIT = 8
/**
 * Candidatos que se piden a la base: el doble del límite, para que una
 * persona con bloqueo no le quite el sitio a otra. Las comprobaciones de
 * bloqueo se hacen solo hasta llenar los 8 (ver `withoutBlocks`).
 */
const CANDIDATES = USER_SEARCH_LIMIT * 2

interface UserSearchResult {
  id: string
  username: string
  avatar_color: string
  avatar_initials: string
}

/**
 * Los primeros `limit` candidatos sin bloqueo con quien busca, en su orden.
 * Pregunta por tandas: primero por los `limit` primeros (en paralelo) y, si
 * alguno tiene bloqueo, por tantos de los siguientes como huecos queden. En
 * el caso normal (sin bloqueos) son `limit` llamadas en una sola tanda.
 */
async function withoutBlocks(
  client: SupabaseClient,
  candidates: UserSearchResult[],
  limit: number,
): Promise<UserSearchResult[]> {
  const out: UserSearchResult[] = []
  let next = 0
  while (out.length < limit && next < candidates.length) {
    const batch = candidates.slice(next, next + (limit - out.length))
    next += batch.length
    const blocked = await Promise.all(batch.map((u) => hasBlockWith(client, u.id)))
    batch.forEach((u, i) => {
      if (!blocked[i]) out.push(u)
    })
  }
  return out
}

export async function GET(request: Request) {
  const auth = await requireUser()
  if (!auth.ok) return auth.response
  // F-13 (D-21): por usuario y compartido entre instancias si hay Upstash.
  const limited = await rateLimit(request, { key: 'users_search', limit: LIMITS.users_search, userId: auth.user.id })
  if (limited) return limited

  const q = new URL(request.url).searchParams.get('q')?.trim().slice(0, MAX_QUERY_LENGTH)
  if (!q || q.length < 2) return ok<UserSearchResult[]>([])

  const { data, error } = await auth.supabase
    .from('users')
    .select('id, username, avatar_color, avatar_initials')
    .ilike('username', `%${escapeLikePattern(q)}%`)
    .neq('id', auth.user.id)
    .limit(CANDIDATES)

  if (error) {
    log.error(`búsqueda de usuarios: ${error.message}`)
    return apiError('internal')
  }
  const users = await withoutBlocks(auth.supabase, (data ?? []) as UserSearchResult[], USER_SEARCH_LIMIT)
  return ok<UserSearchResult[]>(users)
}
