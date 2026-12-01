// ============================================================
// KULTURA — Groups Queries (servidor)
// Uso exclusivo en Server Components y Route Handlers.
// Espejo de src/lib/social/lists.ts — extrae lógica inline de:
//   - src/app/api/groups/route.ts (GET)
//   - src/app/api/groups/[id]/join/route.ts
//   - src/app/[locale]/(app)/groups/[id]/page.tsx
// ============================================================

import { createClient } from '@/lib/supabase/server'
import type { DbGroup, DbGroupMember, DbUser } from '@/types/supabase'
import { blockedAmong } from '@/lib/social/block-check'

// ── Row types ─────────────────────────────────────────────────────────────────

type GroupRow = DbGroup & {
  memberRole?: string
}

type GroupMemberRow = DbGroupMember & {
  users: Pick<DbUser, 'id' | 'username' | 'avatar_color' | 'avatar_initials'> | null
}

// ── Public types ──────────────────────────────────────────────────────────────

export interface Group {
  id: string
  ownerId: string
  name: string
  description: string | null
  coverColor: string
  icon: string | null
  isPublic: boolean
  createdAt: string
  memberRole?: string
}

export interface GroupMember {
  groupId: string
  userId: string
  role: 'owner' | 'member'
  joinedAt: string
  user: {
    id: string
    username: string
    avatarColor: string
    avatarInitials: string
  } | null
}

/** Grupo en la pestaña "Descubrir": metadata + nº de miembros + si ya soy miembro. */
export interface DiscoverGroup {
  id: string
  ownerId: string
  name: string
  description: string | null
  coverColor: string
  icon: string | null
  createdAt: string
  memberCount: number
  isMember: boolean
}

export type DiscoverScope = 'all' | 'joined' | 'unjoined'
export type DiscoverSize = 'all' | 'small' | 'medium' | 'large'

export interface DiscoverGroupsParams {
  q?: string
  scope?: DiscoverScope
  size?: DiscoverSize
  limit?: number
  offset?: number
}

// ── Mappers ───────────────────────────────────────────────────────────────────

// El acento rojo legacy (#E82020) sigue siendo el default histórico en la
// columna `cover_color` (mismo patrón que avatar_color, ver Avatar.tsx
// LEGACY_RED) — se remapea al leer, no en la fila almacenada. El valor de
// reemplazo es el token real `--accent-pink` (ya migrado a F0 en
// globals.css) — mismo criterio de "acabado visual F0" que GroupsClient
// aplica al remapear este mismo default en el estado optimista tras crear
// un grupo.
const LEGACY_RED = '#E82020'

function resolveCoverColor(coverColor: string): string {
  return coverColor === LEGACY_RED ? 'var(--accent-pink)' : coverColor
}

/** Fila de `groups` → `Group` (con el color legacy ya remapeado). */
export function mapGroup(row: GroupRow): Group {
  return {
    id: row.id,
    ownerId: row.owner_id,
    name: row.name,
    description: row.description,
    coverColor: resolveCoverColor(row.cover_color),
    icon: row.icon ?? null,
    isPublic: row.is_public,
    createdAt: row.created_at,
    memberRole: row.memberRole,
  }
}

function mapMember(row: GroupMemberRow): GroupMember {
  return {
    groupId: row.group_id,
    userId: row.user_id,
    role: row.role,
    joinedAt: row.joined_at,
    user: row.users
      ? {
          id: row.users.id,
          username: row.users.username,
          avatarColor: row.users.avatar_color,
          avatarInitials: row.users.avatar_initials,
        }
      : null,
  }
}

/**
 * Columnas de `groups` que se leen (fase 8.5 G1, B22): antes se pedía todo
 * (`*`), y una columna nueva se colaba sola en la respuesta de la API.
 */
export const GROUP_COLUMNS = 'id, owner_id, name, description, cover_color, icon, is_public, created_at'

// ── Queries ───────────────────────────────────────────────────────────────────

/**
 * Grupos a los que el usuario pertenece (como owner o miembro).
 * Incluye el rol del usuario en cada grupo.
 */
export async function getUserGroups(userId: string): Promise<Group[]> {
  const supabase = await createClient()

  const { data, error } = await supabase
    .from('group_members')
    .select(`group_id, role, groups(${GROUP_COLUMNS})`)
    .eq('user_id', userId)
    .order('joined_at', { ascending: false })

  if (error) throw new Error(`Failed to fetch user groups: ${error.message}`)

  return ((data ?? []) as unknown as Array<{
    group_id: string
    role: string
    groups: Omit<GroupRow, 'memberRole'> | null
  }>)
    .filter((row) => row.groups !== null)
    .map((row) => mapGroup({ ...(row.groups as Omit<GroupRow, 'memberRole'>), memberRole: row.role }))
}

/** Un grupo de «Mis grupos» en «Sala» (fase 8.5 G1). */
export interface MyGroup {
  id: string
  name: string
  description: string | null
  coverColor: string
  icon: string | null
  isPublic: boolean
  role: 'owner' | 'member'
  /** Cuántos miembros tiene (todos: la RLS deja a un miembro verlos). `null` si no se supo. */
  memberCount: number | null
}

/**
 * «Mis grupos» de `/groups` en «Sala» (fase 8.5 G1): los grupos del usuario,
 * con su rol y cuántos miembros tienen, en una sola consulta
 * (`group_members(count)` dentro del grupo). El orden lo pone la pantalla
 * (alfabético, con el idioma de quien mira).
 */
export async function getMyGroups(userId: string): Promise<MyGroup[]> {
  const supabase = await createClient()

  const { data, error } = await supabase
    .from('group_members')
    .select(`role, groups(${GROUP_COLUMNS}, group_members(count))`)
    .eq('user_id', userId)

  if (error) throw new Error(`Failed to fetch my groups: ${error.message}`)

  type Row = {
    role: string
    groups: (Omit<GroupRow, 'memberRole'> & { group_members?: { count: number }[] | null }) | null
  }

  return ((data ?? []) as unknown as Row[]).flatMap(({ role, groups: g }) => {
    if (!g) return []
    const count = g.group_members?.[0]?.count
    return [
      {
        id: g.id,
        name: g.name,
        description: g.description,
        coverColor: resolveCoverColor(g.cover_color),
        icon: g.icon ?? null,
        isPublic: g.is_public,
        role: role === 'owner' ? ('owner' as const) : ('member' as const),
        memberCount: typeof count === 'number' ? count : null,
      },
    ]
  })
}

/** Una invitación a grupo aún sin responder, para `/groups` en «Sala» (fase 8.5 G1, Q9). */
export interface PendingGroupInvitation {
  id: string
  groupId: string
  /**
   * El nombre del grupo: el de hoy si se puede leer (público); si no (un
   * privado no se lee antes de entrar), el que guardó el aviso; `null` si no
   * hay ninguno.
   */
  groupName: string | null
  icon: string | null
  coverColor: string | null
  /** ¿Se puede abrir ya el grupo? Un privado, no: enlazarlo daba un 404. */
  readable: boolean
  /** Quién invitó (`null` si no se pudo leer). */
  inviter: { username: string } | null
}

/** Cuántas invitaciones pendientes se enseñan como mucho. */
const PENDING_INVITATIONS_MAX = 50

/**
 * Invitaciones a grupo pendientes del usuario (fase 8.5 G1). Lanza si no se
 * pueden leer las invitaciones; lo demás (nombre, icono, quién invitó) se
 * completa como se pueda. Las de alguien con quien hay un bloqueo, en
 * cualquier sentido, no salen (bloquear ya las borra; por si acaso).
 */
export async function getPendingGroupInvitations(userId: string): Promise<PendingGroupInvitation[]> {
  const supabase = await createClient()

  const { data, error } = await supabase
    .from('group_invitations')
    .select('id, group_id, inviter_id')
    .eq('invitee_id', userId)
    .eq('status', 'pending')
    .order('created_at', { ascending: false })
    .limit(PENDING_INVITATIONS_MAX)

  if (error) throw new Error(`Failed to fetch pending invitations: ${error.message}`)

  const invitations = (data ?? []) as { id: string; group_id: string; inviter_id: string }[]
  if (invitations.length === 0) return []

  const groupIds = [...new Set(invitations.map((i) => i.group_id))]
  const inviterIds = [...new Set(invitations.map((i) => i.inviter_id))]

  const [groupsRes, noticesRes, invitersRes, blocked] = await Promise.all([
    supabase.from('groups').select(GROUP_COLUMNS).in('id', groupIds),
    supabase
      .from('notifications')
      .select('payload')
      .eq('user_id', userId)
      .eq('type', 'group_invite')
      .order('created_at', { ascending: false })
      .limit(100),
    supabase.from('users').select('id, username').in('id', inviterIds),
    blockedAmong(supabase, userId, inviterIds),
  ])

  const groups = new Map(
    ((groupsRes.error ? [] : groupsRes.data ?? []) as unknown as DbGroup[]).map((g) => [g.id, g])
  )
  const names = new Map<string, string>()
  for (const row of (noticesRes.error ? [] : noticesRes.data ?? []) as { payload: Record<string, unknown> | null }[]) {
    const id = row.payload?.invitationId
    const name = row.payload?.groupName
    if (typeof id === 'string' && typeof name === 'string' && name.trim() && !names.has(id)) names.set(id, name)
  }
  const inviters = new Map(
    ((invitersRes.error ? [] : invitersRes.data ?? []) as { id: string; username: string }[]).map((u) => [u.id, u])
  )

  return invitations
    .filter((i) => !blocked.has(i.inviter_id))
    .map((i) => {
      const group = groups.get(i.group_id)
      const inviter = inviters.get(i.inviter_id)
      return {
        id: i.id,
        groupId: i.group_id,
        groupName: group?.name ?? names.get(i.id) ?? null,
        icon: group?.icon ?? null,
        coverColor: group ? resolveCoverColor(group.cover_color) : null,
        readable: Boolean(group),
        inviter: inviter ? { username: inviter.username } : null,
      }
    })
}

/**
 * Metadata de un grupo por su ID. Retorna null si no existe.
 */
export async function getGroupById(groupId: string): Promise<Group | null> {
  const supabase = await createClient()

  const { data, error } = await supabase
    .from('groups')
    .select(GROUP_COLUMNS)
    .eq('id', groupId)
    .maybeSingle()

  if (error) throw new Error(`Failed to fetch group: ${error.message}`)
  if (!data) return null

  return mapGroup(data as unknown as GroupRow)
}

/** Una persona vetada en el grupo (fase 8.5 G6): solo la ve el dueño (RLS). */
export interface GroupBan {
  userId: string
  username: string
  avatarColor: string | null
  avatarInitials: string | null
  bannedAt: string
}

/** Cuántos vetos se enseñan como mucho (de más reciente a más antiguo). */
export const GROUP_BANS_MAX = 100

/**
 * Los vetados del grupo (fase 8.5 G6, «Vetados»), del más reciente al más
 * antiguo. La RLS (`group_bans_select_owner`) solo se los da al dueño: a
 * cualquier otro, `[]`. Lanza si la lectura falla.
 */
export async function getGroupBans(groupId: string): Promise<GroupBan[]> {
  const supabase = await createClient()

  const { data, error } = await supabase
    .from('group_bans')
    .select('user_id, created_at, users!group_bans_user_id_fkey(username, avatar_color, avatar_initials)')
    .eq('group_id', groupId)
    .order('created_at', { ascending: false })
    .order('user_id', { ascending: true })
    .limit(GROUP_BANS_MAX)

  if (error) throw new Error(`Failed to fetch group bans: ${error.message}`)

  type Row = {
    user_id: string
    created_at: string
    users: { username: string; avatar_color: string | null; avatar_initials: string | null } | null
  }
  return ((data ?? []) as unknown as Row[]).flatMap((r) =>
    r.users
      ? [
          {
            userId: r.user_id,
            username: r.users.username,
            avatarColor: r.users.avatar_color,
            avatarInitials: r.users.avatar_initials,
            bannedAt: r.created_at,
          },
        ]
      : []
  )
}

/**
 * Cuántos miembros tiene el grupo (fase 8.5 G3, B6): un `count` en la base,
 * no la longitud de la lista (que llega cortada a 20). Cuenta a todos, también
 * a quien quien mira tiene bloqueado (`lib/groups/blocks.ts`). `null` si falla:
 * la página cae al número de la lista cargada.
 */
export async function getGroupMemberCount(groupId: string): Promise<number | null> {
  const supabase = await createClient()
  const { count, error } = await supabase
    .from('group_members')
    .select('user_id', { count: 'exact', head: true })
    .eq('group_id', groupId)
  if (error || count === null) return null
  return count
}

/** Cuántos miembros se enseñan al abrir el grupo; el resto, con «Ver todos» (G5). */
export const GROUP_MEMBERS_PAGE = 20

/**
 * Miembros de un grupo con info de perfil. Máximo 20, ordenados por join date
 * (y por id a igual fecha, para que «Ver todos» siga el mismo orden, G5).
 */
export async function getGroupMembers(groupId: string, limit = GROUP_MEMBERS_PAGE): Promise<GroupMember[]> {
  const supabase = await createClient()

  const { data, error } = await supabase
    .from('group_members')
    .select('group_id, user_id, role, joined_at, users(id, username, avatar_color, avatar_initials)')
    .eq('group_id', groupId)
    .order('joined_at', { ascending: true })
    .order('user_id', { ascending: true })
    .limit(limit)

  if (error) throw new Error(`Failed to fetch group members: ${error.message}`)

  return ((data ?? []) as unknown as GroupMemberRow[]).map(mapMember)
}

/**
 * «Ver todos» (fase 8.5 G5, B6): `limit` miembros a partir de `offset`, en el
 * orden de `getGroupMembers`, y si quedan más (se pide uno de más).
 */
export async function getGroupMembersPage(
  groupId: string,
  offset: number,
  limit: number
): Promise<{ members: GroupMember[]; hasMore: boolean }> {
  const supabase = await createClient()

  const { data, error } = await supabase
    .from('group_members')
    .select('group_id, user_id, role, joined_at, users(id, username, avatar_color, avatar_initials)')
    .eq('group_id', groupId)
    .order('joined_at', { ascending: true })
    .order('user_id', { ascending: true })
    .range(offset, offset + limit)

  if (error) throw new Error(`Failed to fetch group members: ${error.message}`)

  const rows = ((data ?? []) as unknown as GroupMemberRow[]).map(mapMember)
  return { members: rows.slice(0, limit), hasMore: rows.length > limit }
}

/** Publicación del muro de un grupo, con el autor. */
export interface GroupPost {
  id: string
  content: string
  created_at: string
  user_id: string
  users: { username: string; avatar_color: string; avatar_initials: string } | null
}

/** Cuántas publicaciones se cargan al abrir el grupo. */
export const GROUP_FEED_PAGE = 50

/**
 * Cursor de «Ver anteriores» (fase 8.5 G4, B14): la fecha de la más antigua
 * de una página llena, o null si no hay más. Se calcula sobre la página tal
 * como llega de la base, antes de quitar las de autores bloqueados (G0d): si
 * no, una página con bloqueados parecería la última.
 */
export function groupFeedCursor(page: Pick<GroupPost, 'created_at'>[], limit = GROUP_FEED_PAGE): string | null {
  return page.length >= limit ? page[page.length - 1].created_at : null
}

/**
 * Últimas publicaciones del grupo (saneamiento 9.2: antes las pedía el
 * navegador). La RLS solo deja leerlas a los miembros: a los demás, [].
 */
export async function getGroupPosts(groupId: string, limit = GROUP_FEED_PAGE): Promise<GroupPost[]> {
  const supabase = await createClient()

  const { data, error } = await supabase
    .from('group_posts')
    .select('id, content, created_at, user_id, users(username, avatar_color, avatar_initials)')
    .eq('group_id', groupId)
    .order('created_at', { ascending: false })
    .limit(limit)

  if (error) throw new Error(`Failed to fetch group posts: ${error.message}`)

  return (data ?? []) as unknown as GroupPost[]
}

/**
 * Rol del usuario en el grupo. Retorna null si no es miembro.
 * Lanza si la lectura falla: tragarse el error pintaba «Unirse» a un miembro.
 */
export async function getMemberRole(
  groupId: string,
  userId: string
): Promise<'owner' | 'member' | null> {
  const supabase = await createClient()

  const { data, error } = await supabase
    .from('group_members')
    .select('role')
    .eq('group_id', groupId)
    .eq('user_id', userId)
    .maybeSingle()

  if (error) throw new Error(`Failed to fetch member role: ${error.message}`)

  return (data?.role as 'owner' | 'member') ?? null
}

/**
 * Boolean: ¿el usuario es miembro (cualquier rol) del grupo?
 */
export async function isGroupMember(groupId: string, userId: string): Promise<boolean> {
  return (await getMemberRole(groupId, userId)) !== null
}

/**
 * Boolean: ¿el usuario es owner del grupo?
 */
export async function isGroupOwner(groupId: string, userId: string): Promise<boolean> {
  return (await getMemberRole(groupId, userId)) === 'owner'
}

// ── Crear ───────────────────────────────────────────────────────────────────

export interface NewGroupInput {
  owner_id: string
  name: string
  description: string | null
  cover_color: string
  is_public: boolean
  icon?: string
}

/**
 * Crea un grupo y devuelve su fila.
 *
 * NO usa `.insert().select()`: un INSERT … RETURNING exige que la fila nueva
 * pase la RLS de SELECT de `groups` (`is_public OR is_group_member(...)`), y
 * el dueño entra en `group_members` por el disparador `on_group_created`, que
 * se ejecuta después de esa comprobación. Con RETURNING, un grupo PRIVADO
 * fallaba siempre con 42501. Se genera el id aquí, se inserta sin RETURNING y
 * se lee después (ya como miembro).
 */
export async function createGroupRow(
  input: NewGroupInput
): Promise<{ group: DbGroup | null; error: { code?: string; message: string } | null }> {
  const supabase = await createClient()
  const id = crypto.randomUUID()

  const { error } = await supabase.from('groups').insert({ id, ...input })
  if (error) return { group: null, error }

  const { data } = await supabase.from('groups').select(GROUP_COLUMNS).eq('id', id).maybeSingle()
  if (data) return { group: data as DbGroup, error: null }

  // Insertado pero no legible (no debería pasar): se devuelve lo que se mandó.
  return {
    group: { ...input, id, icon: input.icon ?? null, created_at: new Date().toISOString() } as DbGroup,
    error: null,
  }
}

// ── Discover ────────────────────────────────────────────────────────────────

/** Fila del RPC `discover_groups`. */
interface DiscoverGroupRpcRow {
  id: string
  owner_id: string
  name: string
  description: string | null
  cover_color: string
  icon: string | null
  created_at: string
  member_count: number
  is_member: boolean
}

/**
 * Grupos para la pestaña "Descubrir" (saneamiento 6.4). El RPC
 * `discover_groups` (SECURITY INVOKER) cuenta miembros, filtra (q, scope,
 * size), ordena (más miembros, luego más reciente) y pagina en SQL; antes se
 * traían todos los grupos con todos sus miembros y se hacía en JS. El límite
 * se recorta a [1, 50] aquí y en la función.
 */
export async function getDiscoverableGroups(
  params: DiscoverGroupsParams = {}
): Promise<DiscoverGroup[]> {
  const supabase = await createClient()

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error('Failed to fetch discoverable groups: not authenticated')

  const { data, error } = await supabase.rpc('discover_groups', {
    p_q: params.q?.trim() || undefined,
    p_scope: params.scope ?? 'all',
    p_size: params.size ?? 'all',
    p_limit: Math.min(Math.max(params.limit ?? 50, 1), 50),
    p_offset: Math.max(params.offset ?? 0, 0),
  })

  if (error) throw new Error(`Failed to fetch discoverable groups: ${error.message}`)

  return ((data ?? []) as unknown as DiscoverGroupRpcRow[]).map((row) => ({
    id: row.id,
    ownerId: row.owner_id,
    name: row.name,
    description: row.description,
    coverColor: resolveCoverColor(row.cover_color),
    icon: row.icon ?? null,
    createdAt: row.created_at,
    memberCount: Number(row.member_count),
    isMember: row.is_member,
  }))
}

// ── Invitaciones ──────────────────────────────────────────────────────────────

/** Amigo invitable a un grupo: perfil mínimo para el picker de la UI (d.2). */
export interface InvitableFriend {
  id: string
  username: string
  avatarColor: string
  avatarInitials: string
}

/**
 * Amigos del owner (friendships accepted, ambas direcciones) que pueden ser
 * invitados a un grupo: excluye a los miembros actuales y a quienes ya tienen
 * una invitación pending. Pensado para el owner del grupo.
 */
export async function getInvitableFriends(
  groupId: string,
  ownerId: string
): Promise<InvitableFriend[]> {
  const supabase = await createClient()

  const [friendsRes, membersRes, pendingRes] = await Promise.all([
    supabase
      .from('friendships')
      .select(
        'requester_id, receiver_id, requester:requester_id(id, username, avatar_color, avatar_initials), receiver:receiver_id(id, username, avatar_color, avatar_initials)'
      )
      .eq('status', 'accepted')
      .or(`requester_id.eq.${ownerId},receiver_id.eq.${ownerId}`),
    supabase.from('group_members').select('user_id').eq('group_id', groupId),
    supabase
      .from('group_invitations')
      .select('invitee_id')
      .eq('group_id', groupId)
      .eq('status', 'pending'),
  ])

  // Fase 8.5 G0b: sin miembros ni pendientes no se sabe a quién excluir; antes
  // se ofrecía a miembros y la invitación fallaba después.
  const failed = friendsRes.error ?? membersRes.error ?? pendingRes.error
  if (failed) {
    throw new Error(`Failed to fetch invitable friends: ${failed.message}`)
  }

  const excluded = new Set<string>([
    ...((membersRes.data ?? []) as { user_id: string }[]).map((m) => m.user_id),
    ...((pendingRes.data ?? []) as { invitee_id: string }[]).map((p) => p.invitee_id),
  ])

  type FriendProfile = Pick<DbUser, 'id' | 'username' | 'avatar_color' | 'avatar_initials'>
  type FriendRow = {
    requester_id: string
    receiver_id: string
    requester: FriendProfile | null
    receiver: FriendProfile | null
  }

  const friends: InvitableFriend[] = []
  const seen = new Set<string>()

  for (const row of (friendsRes.data ?? []) as unknown as FriendRow[]) {
    const otherRaw = row.requester_id === ownerId ? row.receiver : row.requester
    if (!otherRaw) continue
    if (excluded.has(otherRaw.id) || seen.has(otherRaw.id)) continue
    seen.add(otherRaw.id)
    friends.push({
      id: otherRaw.id,
      username: otherRaw.username,
      avatarColor: otherRaw.avatar_color,
      avatarInitials: otherRaw.avatar_initials,
    })
  }

  return friends
}
