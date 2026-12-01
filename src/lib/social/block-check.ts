// ============================================================
// KULTURA — ¿Hay un bloqueo entre quien mira y otra persona? SOLO SERVIDOR.
//
// Lo usan las páginas públicas que enseñan datos de alguien (`/u/…`,
// `/u/…/l/…`, `/u/…/r/…`): con sesión, si hay un bloqueo en CUALQUIER
// sentido, no se enseña nada de esa persona (salvo lo que ya es catálogo).
// Pregunta a la base con la sesión de quien mira (`has_block_with`, que solo
// dice si hay bloqueo, no quién bloqueó). Ante un error, reintenta una vez;
// si sigue fallando: sí (no se enseña).
// Sin sesión, o si quien mira es el dueño, no hay bloqueo posible.
// ============================================================

import type { SupabaseClient } from '@supabase/supabase-js'
import { createLogger } from '@/lib/logger'

const log = createLogger('block-check')

/** Qué dijo una consulta: `true`/`false`, o el código del fallo. */
type Respuesta = { ok: true; blocked: boolean } | { ok: false; code: string }

async function preguntar(client: SupabaseClient, otherId: string): Promise<Respuesta> {
  try {
    const { data, error } = await client.rpc('has_block_with', { p_other: otherId })
    if (error) return { ok: false, code: String((error as { code?: unknown }).code || 'unknown') }
    return { ok: true, blocked: data === true }
  } catch (err) {
    return { ok: false, code: err instanceof Error ? err.name : 'unknown' }
  }
}

/**
 * ¿Hay un bloqueo entre la sesión de `client` y `otherId`? Un fallo se
 * reintenta una vez (fase 8.5 G0e: un fallo suelto escondía una invitación
 * en Avisos, `docs/tests-intermitentes.md`); si vuelve a fallar: sí. Cada
 * fallo va al log con su código, sin ids ni mensaje.
 */
export async function hasBlockWith(client: SupabaseClient, otherId: string): Promise<boolean> {
  const first = await preguntar(client, otherId)
  if (first.ok) return first.blocked
  log.warn('has_block_with falló; se reintenta', { code: first.code })
  const second = await preguntar(client, otherId)
  if (second.ok) return second.blocked
  log.error('has_block_with falló dos veces; se trata como bloqueo', { code: second.code })
  return true
}

/**
 * Igual que `hasBlockWith`, pero sin consultar cuando no hace falta: sin
 * sesión (`viewerId` nulo) o si quien mira es el propio dueño, `false`.
 */
export async function viewerBlockedWith(
  client: SupabaseClient,
  viewerId: string | null | undefined,
  ownerId: string,
): Promise<boolean> {
  if (!viewerId || viewerId === ownerId) return false
  return hasBlockWith(client, ownerId)
}

/**
 * De `ids`, los que tienen un bloqueo (en cualquier sentido) con la sesión de
 * `client`. Una consulta `has_block_with` por id distinto, en paralelo; quien
 * mira nunca cuenta. Si alguna falla dos veces, esa persona cuenta como
 * bloqueada (no se enseña), como en `hasBlockWith`.
 */
export async function blockedAmong(
  client: SupabaseClient,
  viewerId: string,
  ids: Iterable<string>,
): Promise<Set<string>> {
  const others = [...new Set(ids)].filter((id) => id && id !== viewerId)
  const flags = await Promise.all(others.map((id) => hasBlockWith(client, id)))
  return new Set(others.filter((_, i) => flags[i]))
}
