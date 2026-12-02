// ============================================================
// KULTURA — /chat/[id] (Server Component)
// Vista de conversación individual con mensajes.
//
// Fase 8.5 C3: con la bandera `SALA_CHAT`, la conversación de «Sala»
// (`SalaConversationLazy`): la pestaña dice con quién hablas (C7), las
// consultas van en paralelo (C22) y el bloqueo llega del servidor (C19, [Q3]).
// Con la bandera apagada, la página de hoy, igual.
// ============================================================

import { cache } from 'react'
import { createClient } from '@/lib/supabase/server'
import { redirect, notFound } from 'next/navigation'
import { ConversationClient } from './ConversationClient'
import { SalaConversationLazy } from '@/components/chat/sala/SalaConversationLazy'
import { salaChatEnabled } from '@/lib/flags/sala'
import type { Metadata } from 'next'
import { getTranslations } from 'next-intl/server'

interface Props {
  params: Promise<{ locale: string; id: string }>
}

type OtherUser = { id: string; username: string; avatar_color: string; avatar_initials: string }

/**
 * Lo que necesita la conversación de «Sala», leído una vez por petición
 * (`cache`): el título de la pestaña y la página lo comparten. `null` sin
 * sesión; `member: false` si no eres miembro.
 */
const readConversation = cache(async (id: string) => {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return null

  // C22: pertenencia, el otro y si se puede escribir, a la vez.
  const [{ data: member }, { data: otherMember }, canSendResult] = await Promise.all([
    supabase.from('conversation_members').select('user_id').eq('conversation_id', id).eq('user_id', user.id).maybeSingle(),
    supabase
      .from('conversation_members')
      .select('user_id, users(id, username, avatar_color, avatar_initials)')
      .eq('conversation_id', id)
      .neq('user_id', user.id)
      .limit(1)
      .maybeSingle(),
    supabase.rpc('can_send_message', { p_conversation_id: id }),
  ])
  const otherUser = (otherMember as { users: OtherUser | null } | null)?.users ?? null
  // F-11: si la función falla, se deja escribir y decide la base.
  const canSend = !canSendResult.error && typeof canSendResult.data === 'boolean' ? canSendResult.data : true

  // [Q3] a: si yo le he bloqueado, no se vuelve a ofrecer «Bloquear».
  let blocked = false
  if (member && otherUser) {
    const { data: block } = await supabase
      .from('blocks')
      .select('blocked_id')
      .eq('blocker_id', user.id)
      .eq('blocked_id', otherUser.id)
      .maybeSingle()
    blocked = Boolean(block)
  }

  return { userId: user.id, member: Boolean(member), otherUser, canSend, blocked }
})

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const t = await getTranslations('chat')
  if (await salaChatEnabled()) {
    // C7: la pestaña dice con quién hablas («@lucia · Mensajes»).
    const { id } = await params
    const data = await readConversation(id)
    const username = data?.member ? data.otherUser?.username : null
    if (username) return { title: t('sala.tabTitle', { username }) }
  }
  return { title: t('title') }
}

export default async function ConversationPage({ params }: Props) {
  const { locale, id } = await params

  if (await salaChatEnabled()) {
    const data = await readConversation(id)
    if (!data) redirect(`/${locale}/login?next=${encodeURIComponent(`/${locale}/chat/${id}`)}`)
    if (!data.member) notFound()
    return (
      <SalaConversationLazy
        conversationId={id}
        otherUser={data.otherUser}
        currentUserId={data.userId}
        canSend={data.canSend}
        blocked={data.blocked}
      />
    )
  }

  const supabase = await createClient()

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  // Verify membership
  const { data: member } = await supabase
    .from('conversation_members')
    .select('user_id')
    .eq('conversation_id', id)
    .eq('user_id', user.id)
    .maybeSingle()

  if (!member) notFound()

  // Get other member's info
  const { data: otherMember } = await supabase
    .from('conversation_members')
    .select('user_id, users(id, username, avatar_color, avatar_initials)')
    .eq('conversation_id', id)
    .neq('user_id', user.id)
    .limit(1)
    .maybeSingle()

  const otherUser = (otherMember as {
    user_id: string
    users: { id: string; username: string; avatar_color: string; avatar_initials: string } | null
  } | null)?.users ?? null

  // F-11: ¿se puede escribir? (amistad vigente y sin bloqueo). Si la
  // función falla, se deja escribir y decide la base.
  let canSend = true
  const { data: canSendData, error: canSendError } = await supabase.rpc('can_send_message', {
    p_conversation_id: id,
  })
  if (!canSendError && typeof canSendData === 'boolean') canSend = canSendData

  return (
    <main className="page-grid max-md:px-0 [&>*]:max-w-2xl">
      <ConversationClient
        conversationId={id}
        otherUser={otherUser}
        currentUserId={user.id}
        canSend={canSend}
      />
    </main>
  )
}
