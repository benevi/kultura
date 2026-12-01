// ============================================================
// KULTURA — Bloqueos dentro de un grupo (fase 8.5 G0d). SOLO SERVIDOR.
//
// Decisión de Víctor (Q2/Q3): con un bloqueo en cualquier sentido entre quien
// mira y otra persona, en el grupo no se ven sus publicaciones ni su nombre.
// Excepción: el dueño sigue viendo a todos en «Miembros», para poder
// expulsar. Los bloqueos se miran con `has_block_with` por autor distinto
// (`blockedAmong`); si la comprobación falla, cuenta como bloqueo.
//
// Número de miembros: cuenta a TODOS, también a quien no se enseña. Es un
// dato del grupo, no de esa persona, y descontar a los bloqueados haría que
// dos miembros vieran números distintos (y G3 lo leerá de la base con
// `count`, que no sabe de bloqueos).
// ============================================================

import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import { blockedAmong } from '@/lib/social/block-check'
import type { GroupMember, GroupPost } from '@/lib/social/groups'

export interface GroupView {
  /** «Miembros»: sin bloqueados, salvo para el dueño. */
  listedMembers: GroupMember[]
  /** Avatares apilados de la cabecera: sin bloqueados, también para el dueño. */
  previewMembers: GroupMember[]
  /** Muro: sin publicaciones de bloqueados, también para el dueño. */
  posts: GroupPost[]
  /** Todos los miembros cargados, con o sin bloqueo (ver arriba). */
  memberCount: number
}

/** Lo que se enseña del grupo a quien mira, dado el conjunto de bloqueados. */
export function applyGroupBlocks(
  input: { members: GroupMember[]; posts: GroupPost[]; isOwner: boolean },
  blocked: Set<string>,
): GroupView {
  const visible = input.members.filter((m) => !blocked.has(m.userId))
  return {
    listedMembers: input.isOwner ? input.members : visible,
    previewMembers: visible,
    posts: input.posts.filter((p) => !blocked.has(p.user_id)),
    memberCount: input.members.length,
  }
}

/** Pregunta por los bloqueos de los miembros y autores, y aplica la regla. */
export async function groupViewFor(
  client: SupabaseClient,
  viewerId: string,
  input: { members: GroupMember[]; posts: GroupPost[]; isOwner: boolean },
): Promise<GroupView> {
  const blocked = await blockedAmong(client, viewerId, [
    ...input.members.map((m) => m.userId),
    ...input.posts.map((p) => p.user_id),
  ])
  return applyGroupBlocks(input, blocked)
}
