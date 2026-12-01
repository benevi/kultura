'use client'

// ============================================================
// KULTURA — /groups en «Sala» (fase 8.5 G1, bandera SALA_GRUPOS)
// El armazón de Grupos: `h1` «Grupos» y dos vistas en la URL (Q6): «Mis
// grupos» (`/groups`) y «Descubrir» (`/groups?ver=descubrir`), en un `nav`
// con `aria-current` y una barra de tinta (no solo color). Sin el número
// dentro del nombre del enlace (B19).
//
// - **Invitaciones** (Q9): las pendientes, también aquí y no solo en Avisos.
//   Cada una con el icono, el nombre del grupo (enlace solo si ya se puede
//   abrir: un privado daba 404), quién invita y «Aceptar» / «Rechazar» (el
//   nombre accesible dice a qué grupo). Tras responder, el foco va a la
//   invitación que ocupa el hueco o, si no queda ninguna, al `h2`, que lo
//   dice. Una ya respondida o retirada se quita y se dice; otro error, en la
//   fila con «Reintentar», sin mover el foco. Al aceptar, el grupo pasa a
//   «Mis grupos». La sección sale si al cargar había alguna (o un error).
// - **Mis grupos**: por orden alfabético (Q12), una lista con nombre; cada
//   fila con el icono (B21), el nombre como único enlace y, en una línea,
//   «Propietario», el número de miembros y si es privado. Vacío:
//   `SalaBlockState` con «Crear grupo» dentro.
// - **Crear grupo** abre `SalaCreateGroupDialog` (se descarga al pulsar). Al
//   crear, el grupo entra en su sitio, se anuncia y el foco va a su enlace.
// - **Descubrir**: en G1, la búsqueda de hoy (`DiscoverGroupsClient`) bajo
//   este armazón; G2 la pasa a «Sala».
//
// Solo se carga con `next/dynamic` (`SalaGroupsLazy`): con la bandera apagada
// Grupos no descarga su código ni sus hojas.
// ============================================================

import '@/styles/sala/tokens.css'
import '@/styles/sala/fonts.css'

import { useEffect, useId, useMemo, useRef, useState } from 'react'
import dynamic from 'next/dynamic'
import { useLocale, useTranslations } from 'next-intl'
import { Link } from '@/i18n/navigation'
import { cn } from '@/lib/utils/index'
import { CLASES as SALA_LINK, TEXTO_SUELTO } from '@/components/sala/sala-link-classes'
import { SalaBlockState } from '@/components/sala/SalaBlockState'
import { SalaButton } from '@/components/sala/SalaButton'
import { SalaLink } from '@/components/sala/SalaLink'
import { SalaNotice } from '@/components/sala/SalaNotice'
import { useRouter } from '@/i18n/navigation'
import { ApiError } from '@/lib/api/client'
import { respondToGroupInvitation, type GroupSummary } from '@/lib/groups/client'
import type { MyGroup, PendingGroupInvitation } from '@/lib/social/groups'
import { createLogger } from '@/lib/logger'
import { SalaGroupIcon } from './SalaGroupIcon'

const log = createLogger('SalaGroups')

// Se descargan al hacer falta: el diálogo al pulsar «Crear grupo»; la
// búsqueda de hoy, solo en la vista «Descubrir».
const SalaCreateGroupDialog = dynamic(
  () => import('./SalaCreateGroupDialog').then((m) => m.SalaCreateGroupDialog),
  { ssr: false }
)
const DiscoverGroupsClient = dynamic(() =>
  import('@/app/[locale]/(app)/groups/DiscoverGroupsClient').then((m) => m.DiscoverGroupsClient)
)

export type SalaGroupsView = 'mine' | 'discover'

export interface SalaGroupsProps {
  view: SalaGroupsView
  groups: MyGroup[]
  invitations: PendingGroupInvitation[]
  /** No se pudieron leer las invitaciones: se dice, con «Reintentar». */
  invitationsError: boolean
}

type InviteAction = 'accept' | 'reject'

const NAV_LINK = 'relative px-3 text-sala-ink-secondary'
/** Vista actual: tinta y una barra de 4 px bajo la caja de 48 px, como la cabecera. */
const NAV_CURRENT = 'text-sala-ink after:absolute after:inset-x-3 after:bottom-0 after:h-1 after:bg-sala-ink'

/** Separador de datos: un punto a la vista y una coma para el lector de pantalla. */
function Sep() {
  return (
    <>
      <span aria-hidden="true"> · </span>
      <span className="sr-only">, </span>
    </>
  )
}

export function SalaGroups({ view, groups: initialGroups, invitations: initialInvitations, invitationsError }: SalaGroupsProps) {
  const t = useTranslations('groups')
  const tf = useTranslations('friends')
  const tn = useTranslations('notifications')
  const tc = useTranslations('common')
  const te = useTranslations('errors')
  const locale = useLocale()
  const router = useRouter()

  const collator = useMemo(() => new Intl.Collator(locale, { sensitivity: 'base', numeric: true }), [locale])
  const sortByName = (list: MyGroup[]) => [...list].sort((a, b) => collator.compare(a.name, b.name))

  const [groups, setGroups] = useState(() => sortByName(initialGroups))
  const [invitations, setInvitations] = useState(initialInvitations)
  const showInvitations = initialInvitations.length > 0 || invitationsError
  const [busy, setBusy] = useState<{ id: string; action: InviteAction } | null>(null)
  const [failed, setFailed] = useState<{ id: string; action: InviteAction } | null>(null)
  const [announce, setAnnounce] = useState('')
  const [creating, setCreating] = useState(false)

  const ids = { invitations: useId(), mine: useId(), discover: useId() }
  const invitationsHeadingRef = useRef<HTMLHeadingElement>(null)
  /** El primer botón de cada invitación, por su id. */
  const inviteButtons = useRef(new Map<string, HTMLButtonElement>())
  /** El enlace de cada grupo de «Mis grupos», por su id. */
  const groupLinks = useRef(new Map<string, HTMLAnchorElement>())
  /** A qué invitación va el foco cuando se pinte lo que deja la acción (`null`: al `h2`). */
  const inviteFocusNext = useRef<string | null | undefined>(undefined)
  /** A qué grupo va el foco al cerrar «Crear grupo». */
  const createdFocus = useRef<string | null>(null)

  useEffect(() => {
    if (inviteFocusNext.current === undefined) return
    const id = inviteFocusNext.current
    inviteFocusNext.current = undefined
    const target = id ? inviteButtons.current.get(id) : null
    ;(target ?? invitationsHeadingRef.current)?.focus()
  })

  useEffect(() => {
    if (creating || !createdFocus.current) return
    const id = createdFocus.current
    createdFocus.current = null
    // Después de que el diálogo devuelva el foco a «Crear grupo» (lo hace al
    // desmontarse, en su propia tarea): aquí se lleva al grupo nuevo.
    const timer = window.setTimeout(() => groupLinks.current.get(id)?.focus(), 0)
    return () => window.clearTimeout(timer)
  }, [creating, groups])

  function groupName(inv: PendingGroupInvitation): string {
    return inv.groupName ?? t('sala.unnamedGroup')
  }

  async function respond(inv: PendingGroupInvitation, action: InviteAction) {
    if (busy) return
    setBusy({ id: inv.id, action })
    const name = groupName(inv)
    const i = invitations.findIndex((x) => x.id === inv.id)
    const next = (invitations[i + 1] ?? invitations[i - 1])?.id ?? null
    const remove = (message: string) => {
      setFailed(null)
      inviteFocusNext.current = next
      setInvitations((prev) => prev.filter((x) => x.id !== inv.id))
      setAnnounce(message)
    }
    try {
      await respondToGroupInvitation(inv.id, action)
      if (action === 'accept') {
        remove(tn('inviteAcceptedNamed', { group: name }))
        setGroups((prev) =>
          prev.some((g) => g.id === inv.groupId)
            ? prev
            : sortByName([
                ...prev,
                {
                  id: inv.groupId,
                  name,
                  description: null,
                  coverColor: inv.coverColor ?? 'var(--accent-pink)',
                  icon: inv.icon,
                  isPublic: inv.readable,
                  role: 'member',
                  memberCount: null,
                },
              ])
        )
      } else {
        remove(tn('inviteRejectedNamed', { group: name }))
      }
    } catch (err) {
      // Ya respondida (otra pestaña) o retirada: no hay nada que reintentar.
      if (err instanceof ApiError && err.code === 'conflict') remove(tn('inviteResolved'))
      else if (err instanceof ApiError && err.code === 'not_found') remove(tn('inviteGone'))
      else {
        log.error('Group invitation failed', { action, err })
        setFailed({ id: inv.id, action })
      }
    } finally {
      setBusy(null)
    }
  }

  function onCreated(group: GroupSummary) {
    createdFocus.current = group.id
    setGroups((prev) =>
      sortByName([
        ...prev.filter((g) => g.id !== group.id),
        {
          id: group.id,
          name: group.name,
          description: group.description,
          coverColor: group.coverColor,
          icon: group.icon,
          isPublic: group.isPublic,
          role: 'owner',
          memberCount: 1,
        },
      ])
    )
    setAnnounce(t('sala.created', { name: group.name }))
    setCreating(false)
  }

  const loading = (inv: PendingGroupInvitation, action: InviteAction) => ({
    loading: busy?.id === inv.id && busy.action === action,
    loadingLabel: tc('loading'),
  })

  const crear = (
    <SalaButton variant="primary" onClick={() => setCreating(true)} data-sala-groups-create="">
      {tf('createGroup')}
    </SalaButton>
  )

  const views: { key: SalaGroupsView; href: string; label: string }[] = [
    { key: 'mine', href: '/groups', label: t('myGroupsTab') },
    { key: 'discover', href: '/groups?ver=descubrir', label: t('discoverTab') },
  ]

  return (
    <main data-sala-groups="" className="page-grid [&>*]:max-w-3xl py-6 md:py-8 font-sala-text text-sala-ink">
      <header className="mb-6 flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
        <h1 className="sala-type-heading [overflow-wrap:anywhere]">{t('pageTitle')}</h1>
        {view === 'mine' && groups.length > 0 ? crear : null}
      </header>

      <nav aria-label={t('sala.viewsNav')} className="mb-8 bg-sala-panel" data-sala-groups-nav="">
        <ul className="flex flex-wrap gap-1">
          {views.map((v) => (
            <li key={v.key}>
              <Link
                href={v.href}
                aria-current={view === v.key ? 'page' : undefined}
                className={cn(SALA_LINK.standalone, NAV_LINK, view === v.key && NAV_CURRENT)}
              >
                <span className={TEXTO_SUELTO}>{v.label}</span>
              </Link>
            </li>
          ))}
        </ul>
      </nav>

      {/* El resultado de cada acción y sus errores, en regiones que existen desde el principio. */}
      <p role="status" className="sr-only">
        {announce}
      </p>
      <p role="alert" className="sr-only">
        {failed ? tn('inviteActionError') : ''}
      </p>

      {view === 'discover' ? (
        <section aria-labelledby={ids.discover} data-sala-groups-discover="">
          <h2 id={ids.discover} className="sr-only">
            {t('sala.discoverTitle')}
          </h2>
          <DiscoverGroupsClient />
        </section>
      ) : (
        <div className="flex flex-col gap-10">
          {showInvitations ? (
            <section aria-labelledby={ids.invitations} data-sala-groups-invitations="">
              <div className="mb-4 flex items-baseline gap-3">
                <h2
                  id={ids.invitations}
                  ref={invitationsHeadingRef}
                  tabIndex={-1}
                  className="sala-type-data outline-none [overflow-wrap:anywhere] sala-focused:sala-focus"
                >
                  {t('sala.invitationsTitle')}
                </h2>
                {invitations.length > 0 ? (
                  <span aria-hidden="true" className="sala-type-small text-sala-ink-secondary">
                    {invitations.length}
                  </span>
                ) : null}
              </div>
              {invitationsError ? (
                <SalaNotice
                  tone="error"
                  live="off"
                  action={
                    <SalaButton variant="secondary" onClick={() => router.refresh()}>
                      {te('tryAgain')}
                    </SalaButton>
                  }
                >
                  {t('sala.invitationsLoadError')}
                </SalaNotice>
              ) : invitations.length === 0 ? (
                <p className="sala-type-text text-sala-ink-secondary">{t('sala.invitationsEmpty')}</p>
              ) : (
                <ul role="list" aria-labelledby={ids.invitations} className="flex list-none flex-col gap-1">
                  {invitations.map((inv) => {
                    const name = groupName(inv)
                    return (
                      <li
                        key={inv.id}
                        data-sala-group-invitation=""
                        className="flex min-h-sala-target flex-wrap items-center gap-x-3 gap-y-2 bg-sala-panel px-4 py-3"
                      >
                        <SalaGroupIcon name={name} icon={inv.icon} coverColor={inv.coverColor} />
                        <div className="min-w-0 flex-1 basis-40">
                          <p className="sala-type-text font-semibold [overflow-wrap:anywhere]">
                            {inv.readable ? <SalaLink href={`/groups/${inv.groupId}`}>{name}</SalaLink> : name}
                          </p>
                          {inv.inviter ? (
                            <p className="sala-type-small text-sala-ink-secondary [overflow-wrap:anywhere]">
                              {t('sala.invitedBy', { username: inv.inviter.username })}
                            </p>
                          ) : null}
                        </div>
                        <div className="flex w-full flex-wrap gap-2 sm:w-auto">
                          <SalaButton
                            ref={(el: HTMLButtonElement | null) => {
                              if (el) inviteButtons.current.set(inv.id, el)
                              else inviteButtons.current.delete(inv.id)
                            }}
                            variant="primary"
                            aria-label={tn('acceptInvite', { group: name })}
                            onClick={() => void respond(inv, 'accept')}
                            {...loading(inv, 'accept')}
                          >
                            {tn('accept')}
                          </SalaButton>
                          <SalaButton
                            variant="secondary"
                            aria-label={tn('rejectInvite', { group: name })}
                            onClick={() => void respond(inv, 'reject')}
                            {...loading(inv, 'reject')}
                          >
                            {tn('reject')}
                          </SalaButton>
                        </div>
                        {failed?.id === inv.id ? (
                          <SalaNotice
                            tone="error"
                            live="off"
                            className="w-full"
                            action={
                              <SalaButton
                                variant="secondary"
                                onClick={() => void respond(inv, failed.action)}
                                {...loading(inv, failed.action)}
                              >
                                {te('tryAgain')}
                              </SalaButton>
                            }
                          >
                            {tn('inviteActionError')}
                          </SalaNotice>
                        ) : null}
                      </li>
                    )
                  })}
                </ul>
              )}
            </section>
          ) : null}

          <section aria-labelledby={ids.mine} data-sala-groups-mine="">
            <h2 id={ids.mine} className="mb-4 sala-type-data [overflow-wrap:anywhere]">
              {t('myGroupsTab')}
            </h2>
            {groups.length === 0 ? (
              <SalaBlockState headingLevel={3} title={tf('noGroups')} description={t('sala.emptyHint')} action={crear} />
            ) : (
              <ul role="list" aria-labelledby={ids.mine} className="flex list-none flex-col gap-1">
                {groups.map((g) => {
                  const datos = [
                    g.role === 'owner' ? t('sala.owner') : null,
                    g.memberCount !== null ? t('membersCount', { count: g.memberCount }) : null,
                    g.isPublic ? null : t('sala.privateNote'),
                  ].filter((x): x is string => Boolean(x))
                  return (
                    <li
                      key={g.id}
                      data-sala-group=""
                      className="flex min-h-sala-target items-center gap-3 bg-sala-panel px-4 py-3"
                    >
                      <SalaGroupIcon name={g.name} icon={g.icon} coverColor={g.coverColor} />
                      <div className="min-w-0 flex-1">
                        <p className="sala-type-text font-semibold [overflow-wrap:anywhere]">
                          <SalaLink
                            ref={(el: HTMLAnchorElement | null) => {
                              if (el) groupLinks.current.set(g.id, el)
                              else groupLinks.current.delete(g.id)
                            }}
                            href={`/groups/${g.id}`}
                          >
                            {g.name}
                          </SalaLink>
                        </p>
                        {datos.length > 0 ? (
                          <p className="sala-type-small text-sala-ink-secondary [overflow-wrap:anywhere]">
                            {datos.map((d, i) => (
                              <span key={d}>
                                {i > 0 ? <Sep /> : null}
                                {d}
                              </span>
                            ))}
                          </p>
                        ) : null}
                      </div>
                    </li>
                  )
                })}
              </ul>
            )}
          </section>
        </div>
      )}

      {creating ? <SalaCreateGroupDialog onClose={() => setCreating(false)} onCreated={onCreated} /> : null}
    </main>
  )
}
