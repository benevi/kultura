// ============================================================
// KULTURA — Route Handler: /api/chat/[id]
// GET:    los últimos mensajes (?before=<created_at>&beforeId=<id> para los anteriores; C25;
//         ?after=<created_at>&afterId=<id> para los que llegaron después; C6)
// POST:   { content } → enviar (201)
// DELETE: salir de la conversación (F-11)
// Un id que no es uuid es una conversación que no existe (`not_found`).
// ============================================================

import { LIMITS } from '@/lib/rate-limit'
import { apiError, parseBody, parseQuery, rateLimit, requireUser, respond } from '@/lib/api/route'
import { messageSendSchema, messagesQuerySchema } from '@/lib/api/contracts/chat'
import { uuidSchema } from '@/lib/api/contracts/common'
import { leaveConversation, readMessages, sendMessage } from '@/lib/chat/service'

interface Params {
  params: Promise<{ id: string }>
}

const notFound = () => apiError('not_found', { message: 'Conversation not found' })

/** GET /api/chat/[id] */
export async function GET(request: Request, { params }: Params) {
  const auth = await requireUser()
  if (!auth.ok) return auth.response
  const limited = await rateLimit(request, { key: 'chat_read', limit: LIMITS.chat_read, userId: auth.user.id })
  if (limited) return limited
  const { id } = await params
  if (!uuidSchema.safeParse(id).success) return notFound()
  const query = parseQuery(request, messagesQuerySchema)
  if (!query.ok) return query.response

  const { before, beforeId, after, afterId } = query.value
  const newer = after !== undefined && afterId !== undefined ? { at: after, id: afterId } : undefined
  return respond(await readMessages(auth.supabase, auth.user.id, id, before, beforeId, newer))
}

/** POST /api/chat/[id] */
export async function POST(request: Request, { params }: Params) {
  const auth = await requireUser()
  if (!auth.ok) return auth.response
  const limited = await rateLimit(request, { key: 'chat_message', limit: LIMITS.chat_message, userId: auth.user.id })
  if (limited) return limited
  const { id } = await params
  if (!uuidSchema.safeParse(id).success) return notFound()
  const body = await parseBody(request, messageSendSchema)
  if (!body.ok) return body.response

  return respond(await sendMessage(auth.supabase, auth.user.id, id, body.value.content), { status: 201 })
}

/** DELETE /api/chat/[id] */
export async function DELETE(request: Request, { params }: Params) {
  const auth = await requireUser()
  if (!auth.ok) return auth.response
  const limited = await rateLimit(request, { key: 'chat_leave', limit: LIMITS.chat_create, userId: auth.user.id })
  if (limited) return limited
  const { id } = await params
  if (!uuidSchema.safeParse(id).success) return notFound()

  return respond(await leaveConversation(auth.supabase, auth.user.id, id))
}
