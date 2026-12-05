// ============================================================
// KULTURA — Notifications Queries (servidor)
// Helpers server-side para notificaciones del usuario.
// ============================================================

import { createClient } from '@/lib/supabase/server'
import type { DbNotification } from '@/types/supabase'
import { createLogger } from '@/lib/logger'
import { blockedAmong } from '@/lib/social/block-check'

const log = createLogger('social/notifications')

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** Quien manda el aviso, tal como es hoy (fase 8.5 Av2, Q5): el avatar y el nombre al día. */
export interface NotificationPerson {
  username: string
  avatarInitials: string
  avatarColor: string | null
  avatarIcon: string | null
}

export interface AppNotification {
  id: string
  type: 'recommendation' | 'list_invite' | 'group_invite' | 'invite_accepted'
  payload: Record<string, unknown>
  readAt: string | null
  createdAt: string
  /** Av2 (Q5): el perfil de quien lo manda; `null` si no se encontró (cuenta borrada, error). */
  person?: NotificationPerson | null
  /** Av2 (Q5): la portada de la obra recomendada; `null` si no hay. */
  poster?: string | null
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

/**
 * Los últimos 50 avisos. `withPeople` (Avisos en «Sala», Av2): con el perfil
 * de quien manda cada uno y la portada de las recomendaciones; la página de
 * hoy no los usa y no los pide.
 */
export async function getNotifications(userId: string, { withPeople = false }: { withPeople?: boolean } = {}): Promise<AppNotification[]> {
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
  const blocked = inviters.length === 0 ? new Set<string>() : await blockedAmong(supabase, userId, inviters)
  const visible = notifications.filter(
    (n) => !(n.type === 'group_invite' && typeof n.payload.fromUserId === 'string' && blocked.has(n.payload.fromUserId))
  )
  return withPeople ? withPeopleAndPosters(supabase, visible) : visible
}

type Supabase = Awaited<ReturnType<typeof createClient>>

/** Quién manda el aviso: `fromUserId`; en `invite_accepted`, quien entró (`userId`). */
export function senderIdOf(n: AppNotification): string | null {
  const id = n.type === 'invite_accepted' ? (n.payload.userId ?? n.payload.fromUserId) : n.payload.fromUserId
  return typeof id === 'string' && UUID_RE.test(id) ? id : null
}

/** La obra de una recomendación (`movie_603`). */
function mediaIdOf(n: AppNotification): string | null {
  const id = n.payload.mediaId
  return n.type === 'recommendation' && typeof id === 'string' && id.length <= 200 ? id : null
}

/**
 * Fase 8.5 Av2 (Q5): el perfil de quien manda cada aviso (avatar y nombre de
 * hoy, no el que tenía al mandarlo) y la portada de las recomendaciones. Dos
 * consultas, en paralelo y solo si hace falta. Ante un error, los avisos
 * salen sin ellos: la fila usa el nombre guardado y ninguna portada.
 */
async function withPeopleAndPosters(supabase: Supabase, notifications: AppNotification[]): Promise<AppNotification[]> {
  const personIds = [...new Set(notifications.map(senderIdOf).filter((v): v is string => v !== null))]
  const mediaIds = [...new Set(notifications.map(mediaIdOf).filter((v): v is string => v !== null))]
  if (personIds.length === 0 && mediaIds.length === 0) return notifications

  let people: { data: unknown[] | null; error: { code?: string } | null }
  let media: { data: unknown[] | null; error: { code?: string } | null }
  try {
    ;[people, media] = await Promise.all([
    personIds.length === 0
      ? Promise.resolve({ data: [], error: null })
      : supabase.from('users').select('id, username, avatar_initials, avatar_color, avatar_icon').in('id', personIds),
    mediaIds.length === 0
      ? Promise.resolve({ data: [], error: null })
      : supabase.from('media').select('id, poster').in('id', mediaIds),
    ])
  } catch (err) {
    // Un fallo de red no tumba la página: los avisos salen sin ellos.
    log.error('notification senders/posters threw', { err })
    return notifications
  }
  if (people.error) log.error('notification senders failed', { code: people.error.code })
  if (media.error) log.error('notification posters failed', { code: media.error.code })

  type PersonRow = { id: string; username: string; avatar_initials: string; avatar_color: string | null; avatar_icon: string | null }
  const personById = new Map(
    ((people.error ? [] : people.data ?? []) as PersonRow[]).map((r) => [
      r.id,
      { username: r.username, avatarInitials: r.avatar_initials, avatarColor: r.avatar_color, avatarIcon: r.avatar_icon },
    ])
  )
  const posterById = new Map(
    ((media.error ? [] : media.data ?? []) as { id: string; poster: string | null }[]).map((r) => [r.id, r.poster])
  )
  return notifications.map((n) => {
    const personId = senderIdOf(n)
    const mediaId = mediaIdOf(n)
    return {
      ...n,
      person: personId ? (personById.get(personId) ?? null) : null,
      poster: mediaId ? (posterById.get(mediaId) ?? null) : null,
    }
  })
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
