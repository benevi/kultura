// ============================================================
// KULTURA — /groups (Server Component)
// Descubrimiento de grupos + "Mis grupos". Requiere autenticación.
// ============================================================

import { createClient } from '@/lib/supabase/server'
import { PageHeading } from '@/components/layout/PageHeading'
import { IconGroups } from '@/components/icons'
import { redirect } from 'next/navigation'
import { getTranslations } from 'next-intl/server'
import { getMyGroups, getPendingGroupInvitations, getUserGroups } from '@/lib/social/groups'
import { GroupsClient, type MyGroup } from '../GroupsClient'
import type { Metadata } from 'next'
import { createLogger } from '@/lib/logger'
import { salaGruposEnabled } from '@/lib/flags/sala'
import { SalaGroupsLazy } from '@/components/groups/sala/SalaGroupsLazy'

const log = createLogger('groups/page')

interface Props {
  params: Promise<{ locale: string }>
  searchParams: Promise<{ ver?: string | string[] }>
}

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('groups')
  return { title: t('pageTitle') }
}

export default async function GroupsPage({ params, searchParams }: Props) {
  const supabase = await createClient()
  const { data: { user }, error: authError } = await supabase.auth.getUser()

  // Fase 8.5 G1: con `SALA_GRUPOS` encendida, Grupos en «Sala»: dos vistas en
  // la URL (Q6, `?ver=descubrir`), las invitaciones pendientes (Q9) y «Mis
  // grupos» con su número de miembros. Si fallan las invitaciones, la página
  // sale igual con un aviso que lo dice; si fallan los grupos, `error.tsx`.
  if (await salaGruposEnabled()) {
    const { locale } = await params
    if (authError || !user) redirect(`/${locale}/login?next=${encodeURIComponent(`/${locale}/groups`)}`)
    const { ver } = await searchParams
    // Cada vista con su `key`: al pasar de una a otra por el `nav` (misma
    // ruta, otra búsqueda) el estado de la otra no se queda (salían «Mis
    // grupos» vacíos al volver de Descubrir).
    if (ver === 'descubrir') {
      return <SalaGroupsLazy key="discover" view="discover" groups={[]} invitations={[]} invitationsError={false} />
    }
    const [groups, pending] = await Promise.all([
      getMyGroups(user.id),
      getPendingGroupInvitations(user.id).then(
        (invitations) => ({ invitations, error: false }),
        (err: unknown) => {
          log.error('pending group invitations failed', { err })
          return { invitations: [], error: true }
        },
      ),
    ])
    return (
      <SalaGroupsLazy
        key="mine"
        view="mine"
        groups={groups}
        invitations={pending.invitations}
        invitationsError={pending.error}
      />
    )
  }

  if (authError || !user) redirect('/login')

  const t = await getTranslations('groups')

  const groups = await getUserGroups(user.id)
  const myGroups: MyGroup[] = groups.map(g => ({
    id: g.id,
    name: g.name,
    description: g.description,
    coverColor: g.coverColor,
    memberRole: g.memberRole,
  }))

  return (
    <main className="page-grid py-8">
      <PageHeading icon={IconGroups}>{t('pageTitle')}</PageHeading>
      <GroupsClient myGroups={myGroups} />
    </main>
  )
}
