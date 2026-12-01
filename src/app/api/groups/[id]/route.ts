// ============================================================
// KULTURA — Route Handler: /api/groups/[id] (fase 8.5 G6)
// PATCH:  el dueño edita el grupo (nombre, descripción, visibilidad, icono)
// DELETE: el dueño borra el grupo (miembros, publicaciones y vetos, en cascada)
// ============================================================

import { LIMITS } from '@/lib/rate-limit'
import { apiError, parseBody, rateLimit, requireUser, respond } from '@/lib/api/route'
import { uuidSchema } from '@/lib/api/contracts/common'
import { groupUpdateSchema } from '@/lib/api/contracts/groups'
import { deleteGroup, updateGroup } from '@/lib/groups/service'

interface Params {
  params: Promise<{ id: string }>
}

/** PATCH /api/groups/[id] */
export async function PATCH(request: Request, { params }: Params) {
  const auth = await requireUser()
  if (!auth.ok) return auth.response
  const limited = await rateLimit(request, { key: 'group_edit', limit: LIMITS.groups_join, userId: auth.user.id })
  if (limited) return limited
  const { id } = await params
  if (!uuidSchema.safeParse(id).success) return apiError('not_found', { message: 'Group not found' })
  const body = await parseBody(request, groupUpdateSchema)
  if (!body.ok) return body.response

  return respond(await updateGroup(auth.supabase, auth.user.id, id, body.value))
}

/** DELETE /api/groups/[id] */
export async function DELETE(request: Request, { params }: Params) {
  const auth = await requireUser()
  if (!auth.ok) return auth.response
  const limited = await rateLimit(request, { key: 'group_delete', limit: LIMITS.groups_join, userId: auth.user.id })
  if (limited) return limited
  const { id } = await params
  if (!uuidSchema.safeParse(id).success) return apiError('not_found', { message: 'Group not found' })

  return respond(await deleteGroup(auth.supabase, auth.user.id, id))
}
