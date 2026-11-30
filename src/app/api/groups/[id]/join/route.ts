// ============================================================
// KULTURA — Route Handler: /api/groups/[id]/join
// POST { action: 'join' | 'leave' }: entrar (201 si entra ahora, 200 si ya
// estaba; { joined: true }) o salir (200, { joined: false }; idempotente).
// Sin cuerpo alterna, como antes (clientes viejos). El dueño no puede salir.
// ============================================================

import { LIMITS } from '@/lib/rate-limit'
import { apiError, parseBody, rateLimit, requireUser, respond } from '@/lib/api/route'
import { uuidSchema } from '@/lib/api/contracts/common'
import { joinBodySchema } from '@/lib/api/contracts/groups'
import { success } from '@/lib/api/result'
import { setMembership } from '@/lib/groups/service'

interface Params {
  params: Promise<{ id: string }>
}

/** POST /api/groups/[id]/join */
export async function POST(request: Request, { params }: Params) {
  const auth = await requireUser()
  if (!auth.ok) return auth.response
  const limited = await rateLimit(request, { key: 'groups_join', limit: LIMITS.groups_join, userId: auth.user.id })
  if (limited) return limited
  const { id } = await params
  if (!uuidSchema.safeParse(id).success) return apiError('not_found', { message: 'Group not found' })

  const body = await parseBody(request, joinBodySchema, { maxBytes: 1024, allowEmpty: true })
  if (!body.ok) return body.response

  const result = await setMembership(auth.supabase, auth.user.id, id, body.value.action)
  if (!result.ok) return respond(result)
  const { joined, changed } = result.value
  return respond(success({ joined }), joined && changed ? { status: 201 } : undefined)
}
