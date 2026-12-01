// ============================================================
// KULTURA — Servicio de grupos (saneamiento 6.3)
// La lógica que antes vivía en los handlers de /api/groups/**. No sabe de
// HTTP: recibe la entrada ya validada por zod y devuelve un `ServiceResult`.
// Las lecturas compartidas con las páginas siguen en `lib/social/groups.ts`.
//
// F-11: expulsar miembros y que el dueño borre posts ajenos.
// ============================================================

import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import { createAdminClient } from '@/lib/supabase/admin'
import { createLogger } from '@/lib/logger'
import { isRlsDenied } from '@/lib/social/friends'
import { blockedAmong, hasBlockWith } from '@/lib/social/block-check'
import {
  createGroupRow,
  getDiscoverableGroups,
  getGroupById,
  getGroupMembersPage,
  getInvitableFriends,
  getMemberRole,
  getUserGroups,
  GROUP_COLUMNS,
  GROUP_FEED_PAGE,
  groupFeedCursor,
  mapGroup,
  type DiscoverGroup,
  type DiscoverGroupsParams,
  type Group,
  type GroupPost,
  type InvitableFriend,
} from '@/lib/social/groups'
import { GROUP_ERRORS } from '@/lib/groups/errors'
import { failure, success, type ServiceResult } from '@/lib/api/result'
import type { DbGroupInvitation } from '@/types/supabase'

const log = createLogger('groups/service')

/** Color por defecto de un grupo nuevo (se remapea al leer, ver mapGroup). */
const DEFAULT_COVER = '#E82020'

export interface GroupInvitation {
  id: string
  groupId: string
  inviterId: string
  inviteeId: string
  status: 'pending' | 'accepted'
  createdAt: string
}

/** Las lecturas de `lib/social/groups` lanzan: aquí pasan a `internal`. */
async function guarded<T>(what: string, fn: () => Promise<T>): Promise<ServiceResult<T>> {
  try {
    return success(await fn())
  } catch (err) {
    log.error(`Failed to ${what}`, { err })
    return failure('internal', { message: `Failed to ${what}` })
  }
}

// ── Grupos ───────────────────────────────────────────────────────────────────

/** Mis grupos (dueño o miembro), con mi rol. */
export function listMyGroups(userId: string): Promise<ServiceResult<Group[]>> {
  return guarded('load groups', () => getUserGroups(userId))
}

export interface GroupCreateInput {
  name: string
  description?: string
  cover_color?: string
  is_public: boolean
  icon?: string | null
}

/** Crea un grupo; el disparador `on_group_created` da de alta al dueño. */
export async function createGroup(userId: string, input: GroupCreateInput): Promise<ServiceResult<Group>> {
  const { group, error } = await createGroupRow({
    owner_id: userId,
    name: input.name,
    description: input.description || null,
    cover_color: input.cover_color ?? DEFAULT_COVER,
    is_public: input.is_public,
    // Solo si el usuario eligió icono: mandar una columna que no existe (sin
    // la migración de `groups.icon`) es un error duro, no un no-op.
    ...(input.icon ? { icon: input.icon } : {}),
  })
  if (error || !group) {
    log.error('Failed to create group', { err: error })
    return failure('internal', { message: 'Failed to create group' })
  }
  return success(mapGroup({ ...group, memberRole: 'owner' }))
}

/** El grupo, si existe y quien pide es su dueño. */
async function ownedGroup(groupId: string, userId: string): Promise<ServiceResult<Group>> {
  const found = await guarded('load group', () => getGroupById(groupId))
  if (!found.ok) return found
  if (!found.value) return failure('not_found', { message: 'Group not found' })
  if (found.value.ownerId !== userId) return failure('forbidden', { message: 'Owner only' })
  return success(found.value)
}

export interface GroupUpdateInput {
  name: string
  description: string
  is_public: boolean
  icon: string | null
}

/**
 * Edita el grupo (fase 8.5 G6): nombre, descripción (vacía = sin
 * descripción), visibilidad e icono (null = la inicial). Solo el dueño
 * (también lo exige la política «Owners can update groups»).
 */
export async function updateGroup(
  supabase: SupabaseClient,
  userId: string,
  groupId: string,
  input: GroupUpdateInput
): Promise<ServiceResult<Group>> {
  const owned = await ownedGroup(groupId, userId)
  if (!owned.ok) return owned

  const { data, error } = await supabase
    .from('groups')
    .update({ name: input.name, description: input.description || null, is_public: input.is_public, icon: input.icon })
    .eq('id', groupId)
    .select(GROUP_COLUMNS)
    .maybeSingle()
  if (error) {
    log.error('group update failed', { code: error.code, message: error.message })
    return failure('internal', { message: 'Failed to update group' })
  }
  if (!data) return failure('forbidden', { message: 'Owner only' })
  return success(mapGroup({ ...(data as unknown as Parameters<typeof mapGroup>[0]), memberRole: 'owner' }))
}

/**
 * Borra el grupo (fase 8.5 G6). Solo el dueño (política «Owners can delete
 * groups»); miembros, publicaciones, invitaciones y vetos se van en cascada.
 */
export async function deleteGroup(supabase: SupabaseClient, userId: string, groupId: string): Promise<ServiceResult<null>> {
  const owned = await ownedGroup(groupId, userId)
  if (!owned.ok) return owned

  const { data, error } = await supabase.from('groups').delete().eq('id', groupId).select('id')
  if (error) {
    log.error('group delete failed', { code: error.code, message: error.message })
    return failure('internal', { message: 'Failed to delete group' })
  }
  if ((data ?? []).length === 0) return failure('forbidden', { message: 'Owner only' })
  return success(null)
}

/**
 * Quita el veto de alguien (fase 8.5 G6, «Permitir volver»): podrá volver a
 * entrar solo en un grupo público o aceptar una invitación. Solo el dueño
 * (política `group_bans_delete_owner`). Sin veto, 404.
 */
export async function liftBan(
  supabase: SupabaseClient,
  userId: string,
  groupId: string,
  targetId: string
): Promise<ServiceResult<null>> {
  const owned = await ownedGroup(groupId, userId)
  if (!owned.ok) return owned

  const { data, error } = await supabase
    .from('group_bans')
    .delete()
    .eq('group_id', groupId)
    .eq('user_id', targetId)
    .select('user_id')
  if (error) {
    log.error('group unban failed', { code: error.code, message: error.message })
    return failure('internal', { message: 'Failed to lift ban' })
  }
  if ((data ?? []).length === 0) return failure('not_found', { message: GROUP_ERRORS.notBanned })
  return success(null)
}

/** Pestaña «Descubrir». */
export function discoverGroups(params: DiscoverGroupsParams): Promise<ServiceResult<DiscoverGroup[]>> {
  return guarded('discover groups', () => getDiscoverableGroups(params))
}

/** Rol del usuario en el grupo; si la lectura falla, `internal` (no «no es miembro»). */
function roleOf(groupId: string, userId: string): Promise<ServiceResult<'owner' | 'member' | null>> {
  return guarded('load member role', () => getMemberRole(groupId, userId))
}

export type MembershipAction = 'join' | 'leave'

export interface MembershipChange {
  joined: boolean
  /** `false` si ya estaba así (unirse siendo miembro, salir sin serlo). */
  changed: boolean
}

/**
 * Entra en el grupo o sale de él. Con `action`, la operación es explícita e
 * idempotente: una página desfasada (otra pestaña, doble toque) ya no saca a
 * quien pulsa «Unirse» ni mete a quien pulsa «Salir». Sin `action` alterna,
 * como antes (clientes viejos). El dueño no puede salir.
 */
export async function setMembership(
  supabase: SupabaseClient,
  userId: string,
  groupId: string,
  action?: MembershipAction
): Promise<ServiceResult<MembershipChange>> {
  const group = await guarded('load group', () => getGroupById(groupId))
  if (!group.ok) return group
  if (!group.value) return failure('not_found', { message: 'Group not found' })

  const role = await roleOf(groupId, userId)
  if (!role.ok) return role
  const wants: MembershipAction = action ?? (role.value ? 'leave' : 'join')

  if (wants === 'join') {
    if (role.value) return success({ joined: true, changed: false })
    const { error } = await supabase.from('group_members').insert({ group_id: groupId, user_id: userId, role: 'member' })
    // F-11: la RLS rechaza la entrada (vetado, o grupo privado): «no puedes», no un fallo.
    if (isRlsDenied(error)) return failure('forbidden', { message: GROUP_ERRORS.joinNotAllowed })
    if (error) {
      log.error('Failed to join group', { code: error.code, message: error.message })
      return failure('internal', { message: 'Failed to join group' })
    }
    return success({ joined: true, changed: true })
  }

  if (role.value === 'owner') return failure('forbidden', { message: GROUP_ERRORS.ownerCannotLeave })
  if (!role.value) return success({ joined: false, changed: false })
  const { error } = await supabase.from('group_members').delete().eq('group_id', groupId).eq('user_id', userId)
  if (error) {
    log.error('Failed to leave group', { code: error.code, message: error.message })
    return failure('internal', { message: 'Failed to leave group' })
  }
  return success({ joined: false, changed: true })
}

// ── Invitaciones ─────────────────────────────────────────────────────────────

/** Amigos del dueño que se pueden invitar (ni miembros ni con invitación pendiente). */
export async function listInvitableFriends(
  userId: string,
  groupId: string
): Promise<ServiceResult<InvitableFriend[]>> {
  const role = await roleOf(groupId, userId)
  if (!role.ok) return role
  if (role.value !== 'owner') return failure('forbidden', { message: 'Owner only' })
  return guarded('load invitable friends', () => getInvitableFriends(groupId, userId))
}

/** El dueño invita a un amigo: crea la invitación y la notificación `group_invite`. */
export async function inviteFriend(
  supabase: SupabaseClient,
  userId: string,
  groupId: string,
  inviteeId: string
): Promise<ServiceResult<GroupInvitation>> {
  if (inviteeId === userId) {
    return failure('invalid_input', { message: GROUP_ERRORS.cannotInviteSelf, field: 'inviteeId' })
  }

  const group = await guarded('load group', () => getGroupById(groupId))
  if (!group.ok) return group
  if (!group.value) return failure('not_found', { message: 'Group not found' })
  const role = await roleOf(groupId, userId)
  if (!role.ok) return role
  if (role.value !== 'owner') return failure('forbidden', { message: 'Owner only' })

  // Ids ya validados como uuid: se pueden interpolar en el filtro.
  const { data: friendship } = await supabase
    .from('friendships')
    .select('id')
    .eq('status', 'accepted')
    .or(
      `and(requester_id.eq.${userId},receiver_id.eq.${inviteeId}),and(requester_id.eq.${inviteeId},receiver_id.eq.${userId})`
    )
    .limit(1)
    .maybeSingle()
  if (!friendship) return failure('forbidden', { message: GROUP_ERRORS.notFriends })

  const inviteeRole = await roleOf(groupId, inviteeId)
  if (!inviteeRole.ok) return inviteeRole
  if (inviteeRole.value !== null) {
    return failure('conflict', { message: GROUP_ERRORS.alreadyMember })
  }

  const { data: existing } = await supabase
    .from('group_invitations')
    .select('id')
    .eq('group_id', groupId)
    .eq('invitee_id', inviteeId)
    .eq('status', 'pending')
    .maybeSingle()
  if (existing) return failure('conflict', { message: GROUP_ERRORS.invitationPending })

  // Fase 8.5 G0b: quien entró por invitación y después salió o fue expulsado
  // deja su fila `accepted`, y `UNIQUE (group_id, invitee_id)` impedía volver
  // a invitarle (500). Ya no es miembro (comprobado arriba): esa fila no
  // significa nada y se borra. Con el cliente admin porque la RLS solo deja
  // borrarla a quien la creó, y tras un traspaso de dueño puede ser otro.
  const { error: staleErr } = await createAdminClient()
    .from('group_invitations')
    .delete()
    .eq('group_id', groupId)
    .eq('invitee_id', inviteeId)
    .eq('status', 'accepted')
  if (staleErr) {
    log.error('Failed to clear stale invitation', { code: staleErr.code, message: staleErr.message })
    return failure('internal', { message: 'Failed to create invitation' })
  }

  const { data: row, error } = await supabase
    .from('group_invitations')
    .insert({ group_id: groupId, inviter_id: userId, invitee_id: inviteeId })
    .select('id, group_id, inviter_id, invitee_id, status, created_at')
    .single()
  // Otra invitación entró a la vez (dos pestañas): ya está pendiente.
  if (error?.code === '23505') return failure('conflict', { message: GROUP_ERRORS.invitationPending })
  if (error || !row) {
    log.error('Failed to create invitation', { code: error?.code, message: error?.message })
    return failure('internal', { message: 'Failed to create invitation' })
  }
  const invitation = row as DbGroupInvitation

  // Notificación (best-effort, como en las listas).
  const { data: sender } = await supabase.from('users').select('username').eq('id', userId).maybeSingle()
  const { error: notifErr } = await createAdminClient().from('notifications').insert({
    user_id: inviteeId,
    type: 'group_invite',
    payload: {
      groupId,
      groupName: group.value.name,
      invitationId: invitation.id,
      fromUserId: userId,
      fromUsername: (sender as { username?: string } | null)?.username ?? '',
    },
  })
  if (notifErr) log.error('[E83] notif insert failed', { type: 'group_invite', notifErr })

  return success({
    id: invitation.id,
    groupId: invitation.group_id,
    inviterId: invitation.inviter_id,
    inviteeId: invitation.invitee_id,
    status: invitation.status,
    createdAt: invitation.created_at,
  })
}

/**
 * Acepta una invitación (solo el invitado). La RLS lo restringe al invitado y
 * el disparador `on_invitation_accepted` da el alta. Marca leída la notificación.
 */
export async function acceptInvitation(
  supabase: SupabaseClient,
  userId: string,
  invitationId: string
): Promise<ServiceResult<null>> {
  // RLS: solo la ven el que invita y el invitado.
  const { data: invitation } = await supabase
    .from('group_invitations')
    .select('id, invitee_id, status')
    .eq('id', invitationId)
    .maybeSingle()
  if (!invitation) return failure('not_found', { message: 'Invitation not found' })
  if (invitation.invitee_id !== userId) return failure('forbidden', { message: 'Invitee only' })
  if (invitation.status !== 'pending') return failure('conflict', { message: GROUP_ERRORS.invitationResolved })

  const { error, count } = await supabase
    .from('group_invitations')
    .update({ status: 'accepted' }, { count: 'exact' })
    .eq('id', invitationId)
    .eq('status', 'pending')
  if (error) {
    log.error('Failed to accept invitation', { code: error.code, message: error.message })
    return failure('internal', { message: 'Failed to accept invitation' })
  }
  if (count === 0) return failure('conflict', { message: GROUP_ERRORS.invitationResolved })

  // El payload jsonb guarda invitationId al crearla. Best-effort.
  await supabase
    .from('notifications')
    .update({ read_at: new Date().toISOString() })
    .eq('user_id', userId)
    .eq('type', 'group_invite')
    .eq('payload->>invitationId', invitationId)
  return success(null)
}

/** Rechaza (el invitado) o retira (el que invita) una invitación, y borra su notificación. */
export async function rejectInvitation(
  supabase: SupabaseClient,
  userId: string,
  invitationId: string
): Promise<ServiceResult<null>> {
  const { data: invitation } = await supabase
    .from('group_invitations')
    .select('id, inviter_id, invitee_id')
    .eq('id', invitationId)
    .maybeSingle()
  if (!invitation) return failure('not_found', { message: 'Invitation not found' })
  if (invitation.invitee_id !== userId && invitation.inviter_id !== userId) {
    return failure('forbidden', { message: 'Not part of this invitation' })
  }

  const { error, count } = await supabase
    .from('group_invitations')
    .delete({ count: 'exact' })
    .eq('id', invitationId)
  if (error) {
    log.error('Failed to reject invitation', { code: error.code, message: error.message })
    return failure('internal', { message: 'Failed to reject invitation' })
  }
  if (count === 0) return failure('not_found', { message: 'Invitation not found' })

  await supabase
    .from('notifications')
    .delete()
    .eq('user_id', invitation.invitee_id)
    .eq('type', 'group_invite')
    .eq('payload->>invitationId', invitationId)
  return success(null)
}

// ── Miembros ─────────────────────────────────────────────────────────────────

/** Un miembro tal como lo pinta «Miembros» de «Sala» (G5). */
export interface GroupMemberSummary {
  userId: string
  username: string
  avatarColor: string | null
  avatarInitials: string | null
  role: 'owner' | 'member'
}

/**
 * «Ver todos» (fase 8.5 G5, B6): una página de miembros. Solo para miembros
 * (Q5: a quien no lo es, solo el número). Sin quien tenga un bloqueo con quien
 * mira, salvo para el dueño, que ve a todos para poder expulsar (G0d). El
 * `offset` siguiente cuenta las filas de la base, no las que se enseñan.
 */
export async function listMembers(
  supabase: SupabaseClient,
  userId: string,
  groupId: string,
  offset: number,
  limit: number
): Promise<ServiceResult<{ members: GroupMemberSummary[]; nextOffset: number | null }>> {
  const role = await roleOf(groupId, userId)
  if (!role.ok) return role
  if (role.value === null) return failure('forbidden', { message: 'Members only' })

  const page = await guarded('load members', () => getGroupMembersPage(groupId, offset, limit))
  if (!page.ok) return page

  const blocked =
    role.value === 'owner'
      ? new Set<string>()
      : await blockedAmong(
          supabase,
          userId,
          page.value.members.map((m) => m.userId)
        )
  const members = page.value.members.flatMap((m) =>
    m.user && !blocked.has(m.userId)
      ? [
          {
            userId: m.userId,
            username: m.user.username,
            avatarColor: m.user.avatarColor,
            avatarInitials: m.user.avatarInitials,
            role: m.role,
          },
        ]
      : []
  )
  return success({ members, nextOffset: page.value.hasMore ? offset + limit : null })
}

// ── Moderación ───────────────────────────────────────────────────────────────

/**
 * El dueño expulsa a un miembro (F-11). Se le veta (`group_bans`) para que no
 * vuelva a entrar solo en un grupo público; el dueño puede volver a invitarle.
 */
export async function removeMember(
  supabase: SupabaseClient,
  userId: string,
  groupId: string,
  targetId: string
): Promise<ServiceResult<null>> {
  if (targetId === userId) return failure('invalid_input', { message: GROUP_ERRORS.cannotRemoveSelf })

  const [myRole, targetRole] = await Promise.all([roleOf(groupId, userId), roleOf(groupId, targetId)])
  if (!myRole.ok) return myRole
  if (!targetRole.ok) return targetRole
  if (myRole.value !== 'owner') return failure('forbidden', { message: 'Owner only' })
  if (targetRole.value === null) return failure('not_found', { message: GROUP_ERRORS.notAMember })
  if (targetRole.value === 'owner') return failure('invalid_input', { message: GROUP_ERRORS.cannotRemoveOwner })

  // El veto expulsa por disparador (handle_new_group_ban).
  const { error: banError } = await supabase
    .from('group_bans')
    .upsert(
      { group_id: groupId, user_id: targetId, banned_by: userId },
      { onConflict: 'group_id,user_id', ignoreDuplicates: true }
    )
  if (banError) {
    log.error('group ban failed', { code: banError.code, message: banError.message })
    return failure('internal', { message: 'Failed to remove member' })
  }

  // Y el DELETE directo (política «Group owners can remove members»), por si
  // el disparador o la tabla de vetos faltaran.
  const { error } = await supabase.from('group_members').delete().eq('group_id', groupId).eq('user_id', targetId)
  if (error) {
    log.error('group member remove failed', { code: error.code, message: error.message })
    return failure('internal', { message: 'Failed to remove member' })
  }

  const after = await roleOf(groupId, targetId)
  if (!after.ok) return after
  if (after.value !== null) return failure('forbidden', { message: 'Not removed' })
  return success(null)
}

// ── Posts ────────────────────────────────────────────────────────────────────

/**
 * Una publicación del muro con su autor, para el tiempo real (G0d): el
 * navegador recibe el aviso de una publicación nueva y pide aquí si la puede
 * enseñar. Con un bloqueo en cualquier sentido con el autor (o si no se puede
 * saber), 404, como si no existiera. La RLS ya deja leerla solo a miembros.
 */
export async function getVisiblePost(
  supabase: SupabaseClient,
  userId: string,
  groupId: string,
  postId: string
): Promise<ServiceResult<GroupPost>> {
  const { data, error } = await supabase
    .from('group_posts')
    .select('id, content, created_at, user_id, users(username, avatar_color, avatar_initials)')
    .eq('id', postId)
    .eq('group_id', groupId)
    .maybeSingle()
  if (error) {
    log.error('Failed to load post', { code: error.code, message: error.message })
    return failure('internal', { message: 'Failed to load post' })
  }
  if (!data) return failure('not_found', { message: 'Post not found' })
  const post = data as unknown as GroupPost
  if (post.user_id !== userId && (await hasBlockWith(supabase, post.user_id))) {
    return failure('not_found', { message: 'Post not found' })
  }
  return success(post)
}

/**
 * «Ver anteriores» del muro (fase 8.5 G4, B14): las publicaciones anteriores a
 * `before`, de más nueva a más antigua, sin las de autores con bloqueo (G0d).
 * La RLS solo deja leerlas a miembros: a los demás, una página vacía.
 */
export async function listPostsBefore(
  supabase: SupabaseClient,
  userId: string,
  groupId: string,
  before: string
): Promise<ServiceResult<{ posts: GroupPost[]; nextCursor: string | null }>> {
  const { data, error } = await supabase
    .from('group_posts')
    .select('id, content, created_at, user_id, users(username, avatar_color, avatar_initials)')
    .eq('group_id', groupId)
    .lt('created_at', before)
    .order('created_at', { ascending: false })
    .limit(GROUP_FEED_PAGE)
  if (error) {
    log.error('Failed to load posts', { code: error.code, message: error.message })
    return failure('internal', { message: 'Failed to load posts' })
  }
  const page = (data ?? []) as unknown as GroupPost[]
  const blocked = await blockedAmong(
    supabase,
    userId,
    page.map((p) => p.user_id)
  )
  return success({
    posts: page.filter((p) => !blocked.has(p.user_id)),
    nextCursor: groupFeedCursor(page),
  })
}

/**
 * Publica en el grupo. Desde la migración `group_posts_insert_via_api` la
 * RLS no deja insertar a `authenticated` (así nadie se salta el límite de
 * la ruta): aquí se comprueba que es miembro (un vetado deja de serlo) con
 * su sesión y se inserta con el cliente admin. La demo ya la para el
 * middleware en cualquier escritura a `/api/*`.
 */
export async function createPost(
  supabase: SupabaseClient,
  userId: string,
  groupId: string,
  content: string
): Promise<ServiceResult<{ id: string }>> {
  const { data: member, error: memberErr } = await supabase
    .from('group_members')
    .select('user_id')
    .eq('group_id', groupId)
    .eq('user_id', userId)
    .maybeSingle()
  if (memberErr) {
    log.error('Failed to check membership', { code: memberErr.code, message: memberErr.message })
    return failure('internal', { message: 'Failed to post' })
  }
  if (!member) return failure('forbidden', { message: 'Cannot post in this group' })

  // G4: devuelve el id para que el muro la enseñe sin esperar al tiempo real.
  const { data, error } = await createAdminClient()
    .from('group_posts')
    .insert({ group_id: groupId, user_id: userId, content })
    .select('id')
    .single()
  if (error) {
    log.error('Failed to post', { code: error.code, message: error.message })
    return failure('internal', { message: 'Failed to post' })
  }
  return success({ id: (data as { id: string }).id })
}

/** El autor borra su post y el dueño borra cualquiera. */
export async function deletePost(
  supabase: SupabaseClient,
  userId: string,
  groupId: string,
  postId: string
): Promise<ServiceResult<null>> {
  const { data: post } = await supabase
    .from('group_posts')
    .select('id, user_id')
    .eq('id', postId)
    .eq('group_id', groupId)
    .maybeSingle()
  if (!post) return failure('not_found', { message: 'Post not found' })

  if ((post as { user_id: string }).user_id !== userId) {
    const role = await roleOf(groupId, userId)
    if (!role.ok) return role
    if (role.value !== 'owner') return failure('forbidden', { message: 'Author or owner only' })
  }

  // RETURNING: un DELETE que la RLS filtra no da error, solo no borra nada.
  const { data, error } = await supabase
    .from('group_posts')
    .delete()
    .eq('id', postId)
    .eq('group_id', groupId)
    .select('id')
  if (error) {
    log.error('Failed to delete post', { code: error.code, message: error.message })
    return failure('internal', { message: 'Failed to delete post' })
  }
  if (!data || data.length === 0) return failure('forbidden', { message: 'Not deleted' })
  return success(null)
}
