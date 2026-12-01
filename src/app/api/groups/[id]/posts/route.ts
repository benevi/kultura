// ============================================================
// KULTURA — Route Handler: /api/groups/[id]/posts (saneamiento 4.6)
// GET ?before=ISO → las anteriores (fase 8.5 G4, B14), sin las de autores
// con bloqueo; a quien no es miembro, la RLS le da una página vacía.
// POST: { content } → publicar (201, { id }). Valida y limita antes de
// insertar; quién puede publicar (miembro, sin veto) lo decide el servicio.
// ============================================================

import { LIMITS } from '@/lib/rate-limit'
import { apiError, parseBody, parseQuery, rateLimit, requireUser, respond } from '@/lib/api/route'
import { groupPostSchema, groupPostsQuerySchema } from '@/lib/api/contracts/groups'
import { uuidSchema } from '@/lib/api/contracts/common'
import { createPost, listPostsBefore } from '@/lib/groups/service'

interface Params {
  params: Promise<{ id: string }>
}

/** GET /api/groups/[id]/posts?before= */
export async function GET(request: Request, { params }: Params) {
  const auth = await requireUser()
  if (!auth.ok) return auth.response
  const limited = await rateLimit(request, { key: 'group_post_read', limit: LIMITS.group_post_read, userId: auth.user.id })
  if (limited) return limited
  const { id } = await params
  if (!uuidSchema.safeParse(id).success) return apiError('not_found', { message: 'Group not found' })
  const query = parseQuery(request, groupPostsQuerySchema)
  if (!query.ok) return query.response

  return respond(await listPostsBefore(auth.supabase, auth.user.id, id, query.value.before))
}

/** POST /api/groups/[id]/posts */
export async function POST(request: Request, { params }: Params) {
  const auth = await requireUser()
  if (!auth.ok) return auth.response
  const limited = await rateLimit(request, { key: 'group_posts', limit: LIMITS.group_posts, userId: auth.user.id })
  if (limited) return limited
  const { id } = await params
  if (!uuidSchema.safeParse(id).success) return apiError('not_found', { message: 'Group not found' })
  const body = await parseBody(request, groupPostSchema)
  if (!body.ok) return body.response

  return respond(await createPost(auth.supabase, auth.user.id, id, body.value.content), { status: 201 })
}
