// ============================================================
// KULTURA — Route Handler: /api/groups/[id]/members (fase 8.5 G5)
// GET ?offset&limit → una página de miembros para «Ver todos» (B6). Solo
// miembros (Q5); sin quien tenga un bloqueo con quien mira, salvo el dueño.
// ============================================================

import { LIMITS } from '@/lib/rate-limit'
import { apiError, parseQuery, rateLimit, requireUser, respond } from '@/lib/api/route'
import { uuidSchema } from '@/lib/api/contracts/common'
import { groupMembersQuerySchema } from '@/lib/api/contracts/groups'
import { listMembers } from '@/lib/groups/service'

interface Params {
  params: Promise<{ id: string }>
}

/** GET /api/groups/[id]/members */
export async function GET(request: Request, { params }: Params) {
  const auth = await requireUser()
  if (!auth.ok) return auth.response
  const limited = await rateLimit(request, { key: 'group_members_read', limit: LIMITS.group_post_read, userId: auth.user.id })
  if (limited) return limited
  const { id } = await params
  if (!uuidSchema.safeParse(id).success) return apiError('not_found', { message: 'Group not found' })
  const query = parseQuery(request, groupMembersQuerySchema)
  if (!query.ok) return query.response

  return respond(await listMembers(auth.supabase, auth.user.id, id, query.value.offset, query.value.limit))
}
