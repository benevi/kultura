// ============================================================
// KULTURA — /friends (Server Component)
// Lista de amigos + solicitudes pendientes + enlace de invitación.
// Requiere autenticación.
//
// CRE-7: el enlace que se comparte es la invitación firmada al perfil
// público (`/{locale}/u/{username}?ref={username}&inv={firma}`), que abre sin
// sesión; quien se registra con él queda como amigo. Antes apuntaba a
// `/profile/{username}`, que exige sesión y no llevaba idioma.
// ============================================================

import { createClient } from '@/lib/supabase/server'
import { PageHeading } from '@/components/layout/PageHeading'
import { IconFriends } from '@/components/icons'
import { redirect } from 'next/navigation'
import { getBlockedUsers, getFriends, getPendingFriendships, getPendingRequests } from '@/lib/social/friends'
import { inviteUrl } from '@/lib/analytics/invite'
import { siteUrl } from '@/lib/site-url'
import { FriendsClient } from './FriendsClient'
import type { Metadata } from 'next'
import { getTranslations } from 'next-intl/server'
import { createLogger } from '@/lib/logger'
import { salaAmigosEnabled } from '@/lib/flags/sala'
import { SalaFriendsLazy } from '@/components/friends/sala/SalaFriendsLazy'

const log = createLogger('friends/page')

interface Props {
  params: Promise<{ locale: string }>
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params
  const t = await getTranslations({ locale, namespace: 'friends' })
  return { title: t('title') }
}

export default async function FriendsPage({ params }: Props) {
  const { locale } = await params
  const supabase = await createClient()
  const { data: { user }, error: authError } = await supabase.auth.getUser()
  if (authError || !user) redirect(`/${locale}/login?next=${encodeURIComponent(`/${locale}/friends`)}`)

  // Fase 8.5 AM1: con `SALA_AMIGOS` encendida, Amigos en «Sala»: las
  // solicitudes en los dos sentidos (también las enviadas, P6) y el enlace de
  // invitación (AM2). AM4 (B17): las personas bloqueadas se piden aquí, en el
  // servidor, y no después de hidratar; si fallan, la página sale igual con un
  // aviso que lo dice.
  if (await salaAmigosEnabled()) {
    const [profileRes, friends, pending, blocked] = await Promise.all([
      supabase.from('users').select('username').eq('id', user.id).maybeSingle(),
      getFriends(user.id),
      getPendingFriendships(user.id).then(
        (p) => ({ ...p, error: false }),
        (err: unknown) => {
          log.error('pending requests failed', { err })
          return { received: [], sent: [], error: true }
        },
      ),
      getBlockedUsers(user.id).then(
        (users) => ({ users, error: false }),
        (err: unknown) => {
          log.error('blocked users failed', { err })
          return { users: [], error: true }
        },
      ),
    ])
    // AM2: el enlace de invitación firmado, entero, para compartirlo y para
    // el QR (que se genera en el navegador). Sin nombre, no hay «Invitar».
    const username = profileRes.data?.username
    return (
      <SalaFriendsLazy
        friends={friends}
        received={pending.received}
        sent={pending.sent}
        pendingError={pending.error}
        blocked={blocked.users}
        blockedError={blocked.error}
        inviteUrl={username ? inviteUrl(locale, { id: user.id, username }) : null}
      />
    )
  }

  const t = await getTranslations('friends')

  // Perfil del usuario (para el enlace de invitación)
  const { data: profile } = await supabase
    .from('users')
    .select('username')
    .eq('id', user.id)
    .maybeSingle()

  // AM0b: si fallan las solicitudes, la página sale con los amigos y un aviso
  // con «Reintentar» (antes se callaba el error y decía que no había ninguna).
  // Si fallan los amigos, `error.tsx`, como siempre.
  const [friends, pending] = await Promise.all([
    getFriends(user.id),
    getPendingRequests(user.id).then(
      (requests) => ({ requests, error: false }),
      (err: unknown) => {
        log.error('pending requests failed', { err })
        return { requests: [], error: true }
      },
    ),
  ])

  const profileUrl = profile?.username
    ? inviteUrl(locale, { id: user.id, username: profile.username })
    : siteUrl()

  return (
    <main className="page-grid [&>*]:max-w-2xl py-8">
      <PageHeading icon={IconFriends}>{t('title')}</PageHeading>
      <FriendsClient
        friends={friends}
        pendingRequests={pending.requests}
        pendingError={pending.error}
        profileUrl={profileUrl}
      />
    </main>
  )
}
