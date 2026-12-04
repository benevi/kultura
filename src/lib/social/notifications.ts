// ============================================================
// KULTURA — Notifications Queries (servidor)
// Helpers server-side para notificaciones del usuario.
// ============================================================

import { createClient } from '@/lib/supabase/server'
import type { DbNotification } from '@/types/supabase'
import { createLogger } from '@/lib/logger'
import { blockedAmong } from '@/lib/social/block-check'

const log = createLogger('social/notifications')

export interface AppNotification {
  id: string
  type: 'recommendation' | 'list_invite' | 'group_invite' | 'invite_accepted'
  payload: Record<string, unknown>
  readAt: string | null
  createdAt: string
}

function mapNotification(row: DbNotification): AppNotification {
  return {
    id: row.id,
    type: row.type,
    payload: row.payload,
    readAt: row.read_at,
    createdAt: row.created_at,
  }
}

export async function getNotifications(userId: string): Promise<AppNotification[]> {
  const supabase = await createClient()

  const { data, error } = await supabase
    .from('notifications')
    .select('id, type, payload, read_at, created_at')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(50)

  if (error) throw new Error(`Failed to fetch notifications: ${error.message}`)

  const notifications = (data as DbNotification[]).map(mapNotification)
  // G0d: una invitación a grupo de alguien con quien hay un bloqueo (en
  // cualquier sentido) no se enseña: lleva su nombre. Bloquear ya borra la
  // invitación pendiente, pero el aviso se quedaba. Ante un error, tampoco.
  const inviters = notifications
    .filter((n) => n.type === 'group_invite')
    .map((n) => n.payload.fromUserId)
    .filter((v): v is string => typeof v === 'string')
  if (inviters.length === 0) return notifications
  const blocked = await blockedAmong(supabase, userId, inviters)
  return notifications.filter(
    (n) => !(n.type === 'group_invite' && typeof n.payload.fromUserId === 'string' && blocked.has(n.payload.fromUserId))
  )
}

/**
 * Estado de las invitaciones a grupo de una lista de avisos (fase 8.5 G0a).
 *
 * Abrir Avisos marca todo como leído, así que «leído» no dice si una
 * invitación sigue abierta: antes los botones solo salían sin leer y, a la
 * segunda visita, la invitación quedaba pendiente para siempre.
 */
export interface GroupInviteState {
  /** Ids de las invitaciones aún pendientes; `null` si no se pudo saber. */
  pendingIds: string[] | null
  /**
   * Grupos que quien mira puede abrir (públicos o ya es miembro). Un grupo
   * privado no se puede leer antes de aceptar: enlazarlo daba un 404.
   */
  readableGroupIds: string[]
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

function payloadIds(notifications: AppNotification[], key: 'invitationId' | 'groupId'): string[] {
  const ids = notifications
    .filter((n) => n.type === 'group_invite')
    .map((n) => n.payload[key])
    .filter((v): v is string => typeof v === 'string' && UUID_RE.test(v))
  return [...new Set(ids)]
}

export async function getGroupInviteState(
  userId: string,
  notifications: AppNotification[]
): Promise<GroupInviteState> {
  const invitationIds = payloadIds(notifications, 'invitationId')
  const groupIds = payloadIds(notifications, 'groupId')
  if (invitationIds.length === 0 && groupIds.length === 0) return { pendingIds: [], readableGroupIds: [] }

  const supabase = await createClient()
  const [pending, groups] = await Promise.all([
    invitationIds.length === 0
      ? Promise.resolve({ data: [] as { id: string }[], error: null })
      : supabase
          .from('group_invitations')
          .select('id')
          .eq('invitee_id', userId)
          .eq('status', 'pending')
          .in('id', invitationIds),
    groupIds.length === 0
      ? Promise.resolve({ data: [] as { id: string }[], error: null })
      : supabase.from('groups').select('id').in('id', groupIds),
  ])

  if (pending.error) log.error('group invitations state failed', { code: pending.error.code })
  if (groups.error) log.error('readable groups failed', { code: groups.error.code })

  return {
    // Sin saberlo, los botones salen: la API dice después si ya se respondió.
    pendingIds: pending.error ? null : ((pending.data ?? []) as { id: string }[]).map((r) => r.id),
    // Sin saberlo, sin enlace: mejor texto que un 404.
    readableGroupIds: groups.error ? [] : ((groups.data ?? []) as { id: string }[]).map((r) => r.id),
  }
}

/**
 * Avisos sin leer de la campana. Cuenta lo mismo que enseña la lista: una
 * invitación a grupo de alguien con quien hay un bloqueo no sale en Avisos
 * (G0d), así que tampoco cuenta (fase 8.5 Av0a). La consulta de más solo se
 * hace si hay algo sin leer. Ante un error, 0: la campana no inventa avisos.
 */
export async function getUnreadCount(userId: string): Promise<number> {
  const supabase = await createClient()

  const { count, error } = await supabase
    .from('notifications')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', userId)
    .is('read_at', null)

  if (error || !count) return 0

  const { data: invites, error: invitesError } = await supabase
    .from('notifications')
    .select('payload')
    .eq('user_id', userId)
    .eq('type', 'group_invite')
    .is('read_at', null)
    .limit(50) // como la lista (`getNotifications`)
  if (invitesError) return count

  const inviterOf = (r: { payload: Record<string, unknown> | null }) => {
    const id = r.payload?.fromUserId
    return typeof id === 'string' ? id : null
  }
  const rows = (invites ?? []) as { payload: Record<string, unknown> | null }[]
  const inviters = rows.map(inviterOf).filter((v): v is string => v !== null)
  if (inviters.length === 0) return count

  const blocked = await blockedAmong(supabase, userId, inviters)
  if (blocked.size === 0) return count
  const hidden = rows.filter((r) => {
    const id = inviterOf(r)
    return id !== null && blocked.has(id)
  }).length
  return Math.max(0, count - hidden)
}

/**
 * Marca como leído todo lo pendiente. No lanza: un fallo se registra y los
 * avisos siguen sin leer hasta la próxima visita.
 */
export async function markAllRead(userId: string): Promise<void> {
  const supabase = await createClient()

  const { error } = await supabase
    .from('notifications')
    .update({ read_at: new Date().toISOString() })
    .eq('user_id', userId)
    .is('read_at', null)

  if (error) log.error('markAllRead failed', { code: error.code })
}
