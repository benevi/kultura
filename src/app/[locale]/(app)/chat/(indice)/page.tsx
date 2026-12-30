// ============================================================
// KULTURA — /chat (Server Component)
// Lista de conversaciones del usuario
// ============================================================

import { createClient } from '@/lib/supabase/server'
import { PageHeading } from '@/components/layout/PageHeading'
import { IconChat } from '@/components/icons'
import { redirect } from 'next/navigation'
import { getTranslations } from 'next-intl/server'
import { getFriends } from '@/lib/social/friends'
import { ChatClient } from '../ChatClient'
import type { Metadata } from 'next'
import { listConversations } from '@/lib/chat/service'
import { createLogger } from '@/lib/logger'
import { salaChatEnabled } from '@/lib/flags/sala'
import { SalaChatLazy } from '@/components/chat/sala/SalaChatLazy'

const log = createLogger('chat/page')

interface Props {
  params: Promise<{ locale: string }>
}

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('chat')
  return { title: `${t('title')}` }
}

export default async function ChatPage({ params }: Props) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  // Fase 8.5 C1: con `SALA_CHAT` encendida, Mensajes en «Sala». Las
  // conversaciones se leen aquí, en paralelo con los amigos (C21: antes se
  // pedían en el navegador tras hidratar). Si falla una de las dos, la página
  // sale igual y lo dice donde toca: la lista con «Reintentar», los amigos en
  // «Nueva conversación».
  if (await salaChatEnabled()) {
    const { locale } = await params
    if (!user) redirect(`/${locale}/login?next=${encodeURIComponent(`/${locale}/chat`)}`)
    const [listed, friends] = await Promise.all([
      listConversations(supabase, user.id),
      getFriends(user.id).then(
        (rows) =>
          rows.flatMap((f) =>
            f.otherUser
              ? [
                  {
                    id: f.otherUser.id,
                    username: f.otherUser.username,
                    avatarColor: f.otherUser.avatarColor,
                    avatarInitials: f.otherUser.avatarInitials,
                  },
                ]
              : []
          ),
        (err: unknown) => {
          log.error('chat friends failed', { err })
          return null
        }
      ),
    ])
    return <SalaChatLazy conversations={listed.ok ? listed.value : null} friends={friends} />
  }

  if (!user) redirect('/login')

  const t = await getTranslations('chat')

  // Get friends to populate "new chat" picker
  const friendships = await getFriends(user.id)
  const friends = friendships
    .filter(f => f.otherUser)
    .map(f => ({
      id: f.otherUser!.id,
      username: f.otherUser!.username,
      avatar_color: f.otherUser!.avatarColor,
      avatar_initials: f.otherUser!.avatarInitials,
    }))

  return (
    <main className="page-grid [&>*]:max-w-2xl py-8">
      <PageHeading icon={IconChat}>{t('title')}</PageHeading>
      <ChatClient friends={friends} />
    </main>
  )
}
