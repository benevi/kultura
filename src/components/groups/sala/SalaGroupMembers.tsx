'use client'

// ============================================================
// KULTURA — «Miembros» de un grupo en «Sala» (fase 8.5 G5, bandera SALA_GRUPOS)
//
// - `h2` «Miembros» con el número aparte, en tinta secundaria: el de la base
//   (B6), no el de la lista.
// - Quien no es miembro solo ve el número (Q5): los nombres, al unirse.
// - Los miembros, en un `ul role="list"` de `SalaPersonRow`: avatar de adorno,
//   @nombre como único enlace (al perfil) y «Propietario» en texto (B18).
// - Llegan los 20 primeros; «Ver todos» trae el resto (por páginas de 100),
//   lleva el foco al primero nuevo y anuncia cuántos son (B6).
// - El dueño: «Expulsar» (nombre accesible «Expulsar a @x») con
//   `SalaConfirmDialog`, que dice que no podrá volver a entrar solo. Al
//   expulsar, la fila se va, el foco al `h2` y se anuncia (B12).
//
// Solo se carga con `next/dynamic` (`SalaGroupMembersLazy`).
// ============================================================

import '@/styles/sala/tokens.css'
import '@/styles/sala/fonts.css'

import { useEffect, useId, useRef, useState } from 'react'
import { useTranslations } from 'next-intl'
import { useRouter } from '@/i18n/navigation'
import { SalaButton } from '@/components/sala/SalaButton'
import { SalaConfirmDialog } from '@/components/sala/SalaConfirmDialog'
import { SalaPersonRow } from '@/components/sala/SalaPersonRow'
import { fetchGroupMembers, removeGroupMember, type GroupMemberSummary } from '@/lib/groups/client'

/** Cuántos se piden por vuelta con «Ver todos», y cuántas vueltas como mucho. */
const ALL_PAGE = 100
const ALL_MAX_PAGES = 20

export interface SalaGroupMembersProps {
  groupId: string
  /** Los primeros, leídos en el servidor (sin bloqueados, salvo para el dueño). */
  initialMembers: GroupMemberSummary[]
  /** El número real de miembros (todos, también los que no se enseñan). */
  memberCount: number
  /** Desde dónde sigue «Ver todos» (filas de la base); null si no hay más. */
  nextOffset: number | null
  isMember: boolean
  isOwner: boolean
}

export function SalaGroupMembers({ groupId, initialMembers, memberCount, nextOffset, isMember, isOwner }: SalaGroupMembersProps) {
  const t = useTranslations('groups')
  const tm = useTranslations('moderation')
  const tc = useTranslations('common')
  const router = useRouter()
  const uid = useId()
  const headingId = `${uid}-members`

  const [members, setMembers] = useState(initialMembers)
  const [count, setCount] = useState(memberCount)
  const [offset, setOffset] = useState(nextOffset)
  const [loadingAll, setLoadingAll] = useState(false)
  const [allError, setAllError] = useState('')
  const [announce, setAnnounce] = useState('')
  const [target, setTarget] = useState<GroupMemberSummary | null>(null)
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [removing, setRemoving] = useState(false)
  const [removeError, setRemoveError] = useState<string | null>(null)
  const [focusId, setFocusId] = useState<string | null>(null)

  const headingRef = useRef<HTMLHeadingElement>(null)
  const listRef = useRef<HTMLUListElement>(null)

  useEffect(() => {
    setCount(memberCount)
  }, [memberCount])

  useEffect(() => {
    if (!focusId) return
    listRef.current?.querySelector<HTMLElement>(`[data-sala-member="${CSS.escape(focusId)}"] a`)?.focus()
    setFocusId(null)
  }, [focusId, members])

  async function loadAll() {
    if (offset === null || loadingAll) return
    setLoadingAll(true)
    setAllError('')
    setAnnounce('')
    const fresh: GroupMemberSummary[] = []
    let next: number | null = offset
    try {
      for (let page = 0; next !== null && page < ALL_MAX_PAGES; page++) {
        const res = await fetchGroupMembers(groupId, next, ALL_PAGE)
        fresh.push(...res.members)
        next = res.nextOffset
      }
    } catch {
      setAllError(t('sala.membersError'))
    }
    const known = new Set(members.map((m) => m.userId))
    const added = fresh.filter((m) => !known.has(m.userId) && (known.add(m.userId), true))
    if (added.length > 0) {
      setMembers((prev) => [...prev, ...added])
      setFocusId(added[0].userId)
    }
    setOffset(next)
    if (added.length > 0 || next === null) setAnnounce(t('sala.membersLoaded', { count: added.length }))
    if (added.length === 0 && next === null) headingRef.current?.focus()
    setLoadingAll(false)
  }

  async function confirmRemove() {
    if (!target) return
    setRemoving(true)
    setRemoveError(null)
    try {
      await removeGroupMember(groupId, target.userId)
    } catch {
      setRemoveError(tm('removeMemberError'))
      setRemoving(false)
      return
    }
    // El botón que abrió el diálogo se va con la fila: el diálogo devuelve el foco al `h2` (B12).
    setMembers((prev) => prev.filter((m) => m.userId !== target.userId))
    setCount((n) => Math.max(0, n - 1))
    setRemoving(false)
    setConfirmOpen(false)
    setAnnounce(tm('memberRemoved', { username: `@${target.username}` }))
    // La cabecera también cuenta: que el servidor la vuelva a pintar.
    router.refresh()
  }

  const handle = target ? `@${target.username}` : ''

  return (
    <section data-sala-group-members="" aria-labelledby={headingId} className="flex flex-col gap-4">
      <h2
        ref={headingRef}
        id={headingId}
        tabIndex={-1}
        className="flex flex-wrap items-baseline gap-x-3 sala-type-data outline-none [overflow-wrap:anywhere] sala-focused:sala-focus"
      >
        <span>{t('members')}</span>{' '}
        <span data-sala-members-count="" className="sala-type-small text-sala-ink-secondary">
          {count}
        </span>
      </h2>

      <p role="status" className="sr-only" data-sala-members-status="">
        {announce}
      </p>

      {!isMember ? (
        <p className="sala-type-text text-sala-ink-secondary">{t('sala.membersHidden')}</p>
      ) : (
        <>
          <ul ref={listRef} role="list" aria-labelledby={headingId} className="flex flex-col gap-px">
            {members.map((m) => (
              <SalaPersonRow
                key={m.userId}
                data-sala-member={m.userId}
                person={{ username: m.username, avatarInitials: m.avatarInitials ?? '', avatarColor: m.avatarColor ?? undefined }}
                note={m.role === 'owner' ? t('sala.owner') : undefined}
                actions={
                  isOwner && m.role !== 'owner' ? (
                    <SalaButton
                      variant="quiet"
                      aria-haspopup="dialog"
                      aria-label={tm('removeMemberNamed', { username: `@${m.username}` })}
                      onClick={() => {
                        setRemoveError(null)
                        setTarget(m)
                        setConfirmOpen(true)
                      }}
                    >
                      {tm('removeMember')}
                    </SalaButton>
                  ) : undefined
                }
              />
            ))}
          </ul>

          {offset !== null ? (
            <div className="flex flex-col items-start gap-2">
              <SalaButton variant="secondary" loading={loadingAll} loadingLabel={tc('loading')} onClick={() => void loadAll()}>
                {t('sala.membersAll')}
              </SalaButton>
              <p role="alert" className="sala-type-small text-sala-danger">
                {allError}
              </p>
            </div>
          ) : null}
        </>
      )}

      <SalaConfirmDialog
        open={confirmOpen}
        title={tm('removeMemberConfirmTitle', { username: handle })}
        message={tm('removeMemberConfirmBody')}
        confirmLabel={tm('removeMember')}
        cancelLabel={tm('cancel')}
        danger
        loading={removing}
        loadingLabel={tc('loading')}
        error={removeError}
        finalFocusRef={headingRef}
        onConfirm={() => void confirmRemove()}
        onCancel={() => {
          setConfirmOpen(false)
          setRemoveError(null)
        }}
      />
    </section>
  )
}
