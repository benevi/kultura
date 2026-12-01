// ============================================================
// KULTURA — Cliente de /api/groups (saneamiento 6 y 7)
// Devuelven `data` o lanzan `ApiError` (con `code`, `message` y `status`).
// ============================================================

import { apiFetch } from '@/lib/api/client'

export interface GroupSummary {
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

export interface DiscoverGroupCard {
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

export interface GroupPostWithAuthor {
  id: string
  content: string
  created_at: string
  user_id: string
  users: { username: string; avatar_color: string; avatar_initials: string } | null
}

export interface InvitableFriend {
  id: string
  username: string
  avatarColor: string
  avatarInitials: string
}

export interface GroupCreateBody {
  name: string
  description?: string
  is_public?: boolean
  icon?: string | null
}

export interface DiscoverQuery {
  q?: string
  scope: 'all' | 'joined' | 'unjoined'
  size: 'all' | 'small' | 'medium' | 'large'
  limit: number
  offset: number
}

const group = (id: string) => `/api/groups/${encodeURIComponent(id)}`

/** Crea un grupo: vuelve con `memberRole: 'owner'`. */
export function createGroup(body: GroupCreateBody): Promise<GroupSummary> {
  return apiFetch('/api/groups', { method: 'POST', json: body })
}

export interface GroupUpdateBody {
  name: string
  description: string
  is_public: boolean
  icon: string | null
}

/** Edita el grupo (G6, el dueño): vuelve el grupo editado. */
export function updateGroup(groupId: string, body: GroupUpdateBody): Promise<GroupSummary> {
  return apiFetch(group(groupId), { method: 'PATCH', json: body })
}

/** Borra el grupo (G6, el dueño). */
export async function deleteGroup(groupId: string): Promise<void> {
  await apiFetch(group(groupId), { method: 'DELETE' })
}

/** Quita el veto de alguien (G6, el dueño): podrá volver a entrar. */
export async function liftGroupBan(groupId: string, userId: string): Promise<void> {
  await apiFetch(`${group(groupId)}/bans/${encodeURIComponent(userId)}`, { method: 'DELETE' })
}

/** `signal`: para cancelar una búsqueda vieja cuando llega otra (fase 8.5 G2, B9). */
export function discoverGroups(query: DiscoverQuery, opts: { signal?: AbortSignal } = {}): Promise<DiscoverGroupCard[]> {
  const params = new URLSearchParams()
  if (query.q) params.set('q', query.q)
  params.set('scope', query.scope)
  params.set('size', query.size)
  params.set('limit', String(query.limit))
  params.set('offset', String(query.offset))
  return apiFetch(`/api/groups/discover?${params.toString()}`, { signal: opts.signal })
}

/** Entra en el grupo o sale de él. Explícito: repetirlo no deshace nada. */
export function setGroupMembership(groupId: string, action: 'join' | 'leave'): Promise<{ joined: boolean }> {
  return apiFetch(`${group(groupId)}/join`, { method: 'POST', json: { action } })
}

export function fetchInvitableFriends(groupId: string): Promise<InvitableFriend[]> {
  return apiFetch(`${group(groupId)}/invitations`)
}

export async function inviteToGroup(groupId: string, inviteeId: string): Promise<void> {
  await apiFetch(`${group(groupId)}/invitations`, { method: 'POST', json: { inviteeId } })
}

/** Aceptar (PATCH) o rechazar (DELETE) una invitación. */
export async function respondToGroupInvitation(invitationId: string, action: 'accept' | 'reject'): Promise<void> {
  await apiFetch(`/api/groups/invitations/${encodeURIComponent(invitationId)}`, {
    method: action === 'accept' ? 'PATCH' : 'DELETE',
  })
}

/** Publica en el muro. Devuelve el id (G4), para pedirla con su autor. */
export async function createGroupPost(groupId: string, content: string): Promise<{ id: string }> {
  return apiFetch(`${group(groupId)}/posts`, { method: 'POST', json: { content } })
}

/** «Ver anteriores» (G4, B14): la página anterior a `before` y el cursor siguiente. */
export function fetchOlderGroupPosts(
  groupId: string,
  before: string
): Promise<{ posts: GroupPostWithAuthor[]; nextCursor: string | null }> {
  return apiFetch(`${group(groupId)}/posts?before=${encodeURIComponent(before)}`)
}

/** Publicación del muro con su autor (tiempo real). 404 si no se puede ver. */
export function fetchGroupPost(groupId: string, postId: string): Promise<GroupPostWithAuthor> {
  return apiFetch(`${group(groupId)}/posts/${encodeURIComponent(postId)}`)
}

export async function deleteGroupPost(groupId: string, postId: string): Promise<void> {
  await apiFetch(`${group(groupId)}/posts/${encodeURIComponent(postId)}`, { method: 'DELETE' })
}

export interface GroupMemberSummary {
  userId: string
  username: string
  avatarColor: string | null
  avatarInitials: string | null
  role: 'owner' | 'member'
}

/** «Ver todos» (G5): una página de miembros y el `offset` siguiente (null si no hay más). */
export function fetchGroupMembers(
  groupId: string,
  offset: number,
  limit: number
): Promise<{ members: GroupMemberSummary[]; nextOffset: number | null }> {
  return apiFetch(`${group(groupId)}/members?offset=${offset}&limit=${limit}`)
}

/** El dueño expulsa a un miembro (F-11). */
export async function removeGroupMember(groupId: string, userId: string): Promise<void> {
  await apiFetch(`${group(groupId)}/members/${encodeURIComponent(userId)}`, { method: 'DELETE' })
}
