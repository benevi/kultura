// ============================================================
// KULTURA — /groups/[id] (Server Component)
// Vista de grupo: posts + miembros
// ============================================================

import { createClient } from '@/lib/supabase/server'
import { redirect, notFound } from 'next/navigation'
import { getTranslations } from 'next-intl/server'
import { AVATAR_ICONS } from '@/components/icons/avatars'
import { Avatar } from '@/components/ui/Avatar'
import { Badge } from '@/components/ui/Badge'
import { GroupFeed } from './GroupFeed'
import { JoinGroupButton } from './JoinGroupButton'
import { InviteButton } from './InviteButton'
import { MemberRemoveButton } from './MemberRemoveButton'
import { ReportButton } from '@/components/social/ReportButton'
import { getGroupById, getMemberRole, getGroupMembers, getGroupPosts, getGroupMemberCount, groupFeedCursor, GROUP_MEMBERS_PAGE, getGroupBans } from '@/lib/social/groups'
import { uuidSchema } from '@/lib/api/contracts/common'
import { groupViewFor } from '@/lib/groups/blocks'
import type { Metadata } from 'next'
import { IconCrown } from '@/components/icons'
import { salaGruposEnabled } from '@/lib/flags/sala'
import { SalaGroupDetailLazy } from '@/components/groups/sala/SalaGroupDetailLazy'
import { SalaGroupFeedLazy } from '@/components/groups/sala/SalaGroupFeedLazy'
import { SalaGroupMembersLazy } from '@/components/groups/sala/SalaGroupMembersLazy'
import { SalaGroupBansLazy } from '@/components/groups/sala/SalaGroupBansLazy'

interface Props {
  params: Promise<{ locale: string; id: string }>
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const t = await getTranslations('groups')
  // Fase 8.5 G3 (B16): con «Sala», la pestaña dice el nombre del grupo.
  if (await salaGruposEnabled()) {
    const { id } = await params
    const group = uuidSchema.safeParse(id).success ? await getGroupById(id).catch(() => null) : null
    if (group) return { title: group.name }
  }
  return { title: t('title') }
}

export default async function GroupPage({ params }: Props) {
  const { id } = await params
  const supabase = await createClient()

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')
  // Un id que no es uuid haría fallar la consulta (22P02) y saldría la página
  // de error: es un enlace roto, o sea un 404.
  if (!uuidSchema.safeParse(id).success) notFound()

  const sala = await salaGruposEnabled()

  // Las publicaciones van en paralelo: a quien no es miembro la RLS le da [].
  // Con «Sala», también el número real de miembros (G3, B6) y un miembro de
  // más, para saber si hace falta «Ver todos» (G5).
  const [group, memberRole, loadedMembers, posts, count] = await Promise.all([
    getGroupById(id),
    getMemberRole(id, user.id),
    getGroupMembers(id, sala ? GROUP_MEMBERS_PAGE + 1 : 20),
    getGroupPosts(id),
    sala ? getGroupMemberCount(id) : Promise.resolve(null),
  ])

  if (!group) notFound()

  const moreMembers = sala && loadedMembers.length > GROUP_MEMBERS_PAGE
  const members = moreMembers ? loadedMembers.slice(0, GROUP_MEMBERS_PAGE) : loadedMembers

  const isMember = memberRole !== null
  const isOwner = group.ownerId === user.id

  // «Vetados» (G6): solo el dueño, con «Sala». Si la lectura falla, null (aviso).
  const bans = sala && isOwner ? await getGroupBans(id).catch(() => null) : null

  // G0d: con bloqueo en cualquier sentido, ni sus publicaciones ni su nombre
  // (el dueño sí ve a todos en «Miembros»). El número cuenta a todos.
  const view = await groupViewFor(supabase, user.id, { members, posts, isOwner })
  // Privado no auto-unible: ocultar el botón a quien no es miembro ni owner (evita 403/RLS confuso).
  const showJoin = isMember || isOwner || group.isPublic

  const tG = await getTranslations('groups')

  // Preview "apilado" (avatares apilados): primeros miembros de
  // la lista ya cargada, mismo dato que el sidebar, solo tratamiento visual.
  const stackPreview = view.previewMembers.slice(0, 5)

  // E-AVATAR-ICONS: sin icono elegido, el grupo sigue identificándose por la
  // inicial de su nombre, como hasta ahora.
  const GroupIcon = group.icon ? AVATAR_ICONS[group.icon] : undefined

  // El muro: con «Sala», el de G4 (con «Ver anteriores» desde el cursor de
  // la página tal como llega de la base, antes de quitar bloqueados).
  // «Miembros»: el de hoy, también con «Sala» hasta G5.
  const body = (
    <div className="grid md:grid-cols-3 gap-6">
      {/* Feed */}
      <div className="md:col-span-2">
        {sala ? (
          isMember ? (
            <SalaGroupFeedLazy
              key={id}
              groupId={id}
              currentUserId={user.id}
              initialPosts={view.posts}
              initialCursor={groupFeedCursor(posts)}
              isOwner={isOwner}
            />
          ) : (
            <p className="sala-type-text text-sala-ink-secondary">{tG('joinHint')}</p>
          )
        ) : isMember ? (
          <GroupFeed key={id} groupId={id} currentUserId={user.id} initialPosts={view.posts} isOwner={isOwner} />
        ) : (
          <div
            className="rounded-bento border p-8 text-center text-sm bg-surface-default border-surface-border text-text-secondary"
          >
            {tG('joinHint')}
          </div>
        )}
      </div>

      {/* Members sidebar. Con «Sala», el de G5: a quien no es miembro, solo el número (Q5);
          el dueño, debajo, «Vetados» (G6). */}
      {sala ? (
        <div className="flex flex-col gap-10">
        <SalaGroupMembersLazy
          key={id}
          groupId={id}
          initialMembers={
            isMember
              ? view.listedMembers.flatMap((m) =>
                  m.user
                    ? [
                        {
                          userId: m.userId,
                          username: m.user.username,
                          avatarColor: m.user.avatarColor,
                          avatarInitials: m.user.avatarInitials,
                          role: m.role,
                        },
                      ]
                    : []
                )
              : []
          }
          memberCount={count ?? view.memberCount}
          nextOffset={isMember && moreMembers ? GROUP_MEMBERS_PAGE : null}
          isMember={isMember}
          isOwner={isOwner}
        />
        {isOwner ? (
          <SalaGroupBansLazy
            key={`${id}-bans`}
            groupId={id}
            initialBans={bans?.map((b) => ({
              userId: b.userId,
              username: b.username,
              avatarColor: b.avatarColor,
              avatarInitials: b.avatarInitials,
            })) ?? null}
          />
        ) : null}
        </div>
      ) : (
      <div className="flex flex-col gap-3">
        <h2 className="font-display text-lg font-bold text-text-primary">{tG('members')}</h2>
        <div className="rounded-bento border overflow-hidden bg-surface-default border-surface-border">
          {view.listedMembers.map((m) => (
            m.user && (
              <div
                key={m.user.id}
                className="flex flex-wrap items-center gap-3 px-3 py-2.5 border-t first:border-t-0 border-surface-border"
              >
                {m.role === 'owner' ? (
                  <div
                    className="rounded-full p-[2px] flex-shrink-0 bg-[conic-gradient(from_180deg,var(--accent-yellow),var(--accent-orange),var(--accent-yellow))]"
                  >
                    <Avatar initials={m.user.avatarInitials} color={m.user.avatarColor} size="sm" />
                  </div>
                ) : (
                  <Avatar initials={m.user.avatarInitials} color={m.user.avatarColor} size="sm" />
                )}
                <span className="text-sm flex-1 truncate font-medium text-text-primary">{m.user.username}</span>
                {m.role === 'owner' && (
                  <IconCrown role="img" aria-hidden={false} aria-label={tG('ownerBadge')} className="h-4 w-4 flex-shrink-0 text-accent-yellow" />
                )}
                {isOwner && m.role !== 'owner' && (
                  <MemberRemoveButton groupId={id} userId={m.user.id} username={m.user.username} />
                )}
              </div>
            )
          ))}
        </div>
      </div>
      )}
    </div>
  )

  if (sala) {
    return (
      <SalaGroupDetailLazy
        key={id}
        group={{
          id: group.id,
          name: group.name,
          description: group.description,
          coverColor: group.coverColor,
          icon: group.icon,
          isPublic: group.isPublic,
        }}
        memberCount={count ?? view.memberCount}
        isMember={isMember}
        isOwner={isOwner}
        canJoin={showJoin}
      >
        {body}
      </SalaGroupDetailLazy>
    )
  }

  return (
    <main className="page-grid [&>*]:max-w-3xl py-8 flex flex-col gap-8">
      {/* Group header — card "feature" (gradiente + acento radial) */}
      <div
        className="relative overflow-hidden rounded-bento-xl p-6 md:py-9 md:px-10 flex flex-wrap items-start gap-4"
        style={{
          // Fórmula literal del artboard: acento radial al 60 % en la esquina
          // superior-izquierda (`120% 100% at 20% 10%`) sobre un lineal de
          // 160deg que baja al fondo de página. El matiz sale del `coverColor`
          // del grupo en vez de estar clavado en purple, que es lo que hace
          // que dos grupos no salgan iguales.
          background: `radial-gradient(120% 100% at 20% 10%, color-mix(in oklch, ${group.coverColor} 60%, transparent) 0%, transparent 55%), linear-gradient(160deg, color-mix(in oklch, ${group.coverColor} 35%, var(--surface-base)), var(--surface-base))`,
        }}
      >
        <div
          className="relative z-10 w-14 h-14 rounded-2xl rounded-bl-lg flex-shrink-0 flex items-center justify-center font-display font-extrabold text-xl text-on-accent-pink"
          style={{ background: group.coverColor }}
        >
          {GroupIcon ? (
            <GroupIcon className="w-7 h-7" aria-hidden="true" />
          ) : (
            group.name.slice(0, 1).toUpperCase()
          )}
        </div>
        <div className="relative z-10 flex-1 min-w-0">
          <div className="flex items-center gap-2 min-w-0 flex-wrap">
            {/* Mismo criterio que ListDetail: el nombre del grupo es el
                título de la pantalla y va al tipo del canvas, pero vive dentro
                de la portada con el icono, no en una fila de título. */}
            <h1 className="font-display text-2xl md:text-3xl font-extrabold tracking-tight truncate text-text-primary">
              {group.name}
            </h1>
            {!group.isPublic && (
              <Badge
                variant="muted"
                className="flex-shrink-0 bg-transparent border-2 font-bold border-surface-border text-text-secondary"
              >
                {tG('privateBadge')}
              </Badge>
            )}
          </div>
          {group.description && (
            <p className="text-sm mt-1 text-text-secondary">{group.description}</p>
          )}

          <div className="flex items-center gap-3 mt-3 flex-wrap">
            {/* Amigos/miembros apilados (avatares apilados) */}
            {stackPreview.length > 0 && (
              <div className="flex items-center">
                {stackPreview.map((m, i) => m.user && (
                  <div
                    key={m.user.id}
                    className={`w-10 h-10 rounded-full flex items-center justify-center text-xs font-extrabold text-white border-2 border-surface-base${i === 0 ? '' : ' -ml-3'}`}
                    style={{
                      background: `linear-gradient(135deg, ${m.user.avatarColor}, color-mix(in srgb, ${m.user.avatarColor} 55%, black))`,
                      zIndex: stackPreview.length - i,
                    }}
                  >
                    {m.user.avatarInitials}
                  </div>
                ))}
              </div>
            )}
            <p className="text-sm text-text-tertiary">
              {/* La clave i18n ya incluye el número: pintarlo también aquí fuera
                  daba el "1 1 miembros" visto en producción. Se usa la del
                  namespace `groups`, que además tiene singular ("1 miembro"),
                  en vez de la de `friends`, que siempre decía "miembros". */}
              {tG('membersCount', { count: view.memberCount })}
            </p>
          </div>
        </div>
        {/* `flex-wrap` en la cabecera: en móvil las acciones van en su propia
            línea (así «Salir del grupo» no recorta el nombre), y la
            confirmación de salir baja cuando no cabe al lado. */}
        <div className="relative z-10 basis-full sm:basis-auto flex-shrink-0 ml-auto flex justify-end items-start gap-2">
          {isOwner && <InviteButton groupId={id} />}
          {showJoin && (
            <JoinGroupButton
              groupId={id}
              groupName={group.name}
              isMember={isMember}
              isOwner={isOwner}
              isPublic={group.isPublic}
            />
          )}
        </div>
      </div>

      {/* F-11: denunciar el grupo (nombre, descripción o lo que se publica). */}
      {!isOwner && (
        <div className="-mt-4 flex justify-end">
          <ReportButton targetType="group" targetId={id} contextLabel={group.name} />
        </div>
      )}

      {body}
    </main>
  )
}
