// ============================================================
// KULTURA — Route Handler: /api/groups/[id]/bans/[userId] (fase 8.5 G6)
// DELETE: el dueño quita el veto de alguien («Permitir volver»).
// ============================================================

import { LIMITS } from '@/lib/rate-limit'
import { apiError, rateLimit, requireUser, respond } from '@/lib/api/route'
import { uuidSchema } from '@/lib/api/contracts/common'
import { liftBan } from '@/lib/groups/service'

interface Params {
  params: Promise<{ id: string; userId: string }>
}

/** DELETE /api/groups/[id]/bans/[userId] */
export async function DELETE(request: Request, { params }: Params) {
  const auth = await requireUser()
  if (!auth.ok) return auth.response
  const limited = await rateLimit(request, { key: 'group_unban', limit: LIMITS.groups_join, userId: auth.user.id })
  if (limited) return limited
  const { id, userId } = await params
  if (!uuidSchema.safeParse(id).success || !uuidSchema.safeParse(userId).success) {
    return apiError('not_found', { message: 'Ban not found' })
  }

  return respond(await liftBan(auth.supabase, auth.user.id, id, userId))
}
