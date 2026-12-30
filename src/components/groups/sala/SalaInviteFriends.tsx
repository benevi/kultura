'use client'

// ============================================================
// KULTURA — «Invitar amigos» en «Sala» (fase 8.5 G3, solo el dueño)
// Un `SalaDialog` con los amigos que se pueden invitar, cada uno en un
// `SalaPersonRow` con «Invitar» (nombre accesible «Invitar a @x»):
//
// - Tras invitar, la fila se va, se anuncia «Invitación enviada a @x» y el
//   foco va al «Invitar» de la fila que ocupa su sitio (o la anterior si era
//   la última); si ya no queda nadie, al título del diálogo, con el texto
//   «No quedan amigos por invitar» (B12: antes el foco se perdía).
// - Si falla, el motivo se queda en su fila (ya es miembro, ya tiene una
//   invitación, ya no es tu amigo, u otro) y se anuncia; el foco no se mueve.
// - Cargar la lista: «Cargando…» anunciado; si falla, aviso con «Reintentar».
// ============================================================

import { useCallback, useEffect, useId, useRef, useState } from 'react'
import { useTranslations } from 'next-intl'
import { Link } from '@/i18n/navigation'
import { SalaButton } from '@/components/sala/SalaButton'
import { SalaDialog } from '@/components/sala/SalaDialog'
import { SalaNotice } from '@/components/sala/SalaNotice'
import { SalaPersonRow } from '@/components/sala/SalaPersonRow'
import { ApiError } from '@/lib/api/client'
import { fetchInvitableFriends, inviteToGroup, type InvitableFriend } from '@/lib/groups/client'
import { GROUP_ERRORS } from '@/lib/groups/errors'

type Load = 'loading' | 'error' | 'done'

export function SalaInviteFriends({ groupId }: { groupId: string }) {
  const t = useTranslations('groups')
  const tc = useTranslations('common')
  const te = useTranslations('errors')
  const tch = useTranslations('chat')
  const [open, setOpen] = useState(false)
  const [load, setLoad] = useState<Load>('loading')
  const [friends, setFriends] = useState<InvitableFriend[]>([])
  /** Si hubo amigos al cargar: para decir «no quedan» en vez de «no tienes». */
  const [hadFriends, setHadFriends] = useState(false)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [rowErrors, setRowErrors] = useState<Record<string, string>>({})
  const [announce, setAnnounce] = useState('')
  const [alert, setAlert] = useState('')
  const listId = useId()
  const body = useRef<HTMLDivElement>(null)
  const buttons = useRef(new Map<string, HTMLButtonElement>())
  /** A quién llevar el foco tras pintar (un id de amigo, o `title`). */
  const focusNext = useRef<string | null>(null)

  const loadFriends = useCallback(async () => {
    setLoad('loading')
    try {
      const list = await fetchInvitableFriends(groupId)
      setFriends(list)
      setHadFriends(list.length > 0)
      setLoad('done')
    } catch {
      setLoad('error')
    }
  }, [groupId])

  useEffect(() => {
    if (!open) return
    setRowErrors({})
    setAnnounce('')
    setAlert('')
    void loadFriends()
  }, [open, loadFriends])

  useEffect(() => {
    const target = focusNext.current
    if (!target) return
    focusNext.current = null
    if (target !== 'title') {
      buttons.current.get(target)?.focus()
      return
    }
    // El título del diálogo (lo que lo nombra): se enfoca sin entrar en el Tab.
    const dialog = body.current?.closest<HTMLElement>('[role="dialog"]')
    const titleId = dialog?.getAttribute('aria-labelledby')
    const title = titleId ? document.getElementById(titleId) : null
    if (title) {
      title.tabIndex = -1
      title.focus()
    }
  }, [friends])

  function reason(err: unknown, username: string) {
    const message = err instanceof ApiError ? err.message : ''
    if (message === GROUP_ERRORS.alreadyMember) return t('sala.inviteAlreadyMember', { username })
    if (message === GROUP_ERRORS.invitationPending) return t('sala.inviteAlreadyPending', { username })
    if (message === GROUP_ERRORS.notFriends) return t('sala.inviteNotFriends', { username })
    return t('sala.inviteRowError', { username })
  }

  async function invite(friend: InvitableFriend) {
    if (busyId) return
    setBusyId(friend.id)
    setAnnounce('')
    setAlert('')
    setRowErrors((prev) => {
      const next = { ...prev }
      delete next[friend.id]
      return next
    })
    try {
      await inviteToGroup(groupId, friend.id)
      const index = friends.findIndex((f) => f.id === friend.id)
      const rest = friends.filter((f) => f.id !== friend.id)
      focusNext.current = rest.length === 0 ? 'title' : rest[Math.min(index, rest.length - 1)].id
      setFriends(rest)
      setAnnounce(t('sala.invitedNamed', { username: friend.username }))
    } catch (err) {
      const text = reason(err, friend.username)
      setRowErrors((prev) => ({ ...prev, [friend.id]: text }))
      setAlert(text)
    } finally {
      setBusyId(null)
    }
  }

  return (
    <>
      <SalaButton variant="secondary" onClick={() => setOpen(true)} data-sala-group-invite="">
        {t('inviteFriends')}
      </SalaButton>
      <SalaDialog
        open={open}
        onClose={() => setOpen(false)}
        title={t('inviteFriends')}
        closeLabel={tc('close')}
        dismissible={busyId === null}
      >
        <div ref={body} className="flex flex-col gap-4">
          {/* Lo que pasa, en regiones que existen desde que se abre. */}
          <p role="status" className="sr-only">
            {load === 'loading' ? tc('loading') : announce}
          </p>
          <p role="alert" className="sr-only">
            {alert}
          </p>
          {load === 'error' ? (
            <SalaNotice
              tone="error"
              live="off"
              action={
                <SalaButton variant="secondary" onClick={() => void loadFriends()}>
                  {te('tryAgain')}
                </SalaButton>
              }
            >
              {t('sala.inviteLoadError')}
            </SalaNotice>
          ) : null}
          {load === 'done' && friends.length === 0 ? (
            <>
              <p className="sala-type-text text-sala-ink-secondary">
                {hadFriends ? t('sala.inviteNoneLeft') : t('noInvitableFriends')}
              </p>
              {hadFriends ? null : (
                <SalaButton asChild variant="primary" className="self-start">
                  <Link href="/friends">{tch('sala.goToFriends')}</Link>
                </SalaButton>
              )}
            </>
          ) : null}
          {load === 'done' && friends.length > 0 ? (
            <ul role="list" aria-label={t('inviteFriends')} className="flex list-none flex-col gap-1">
              {friends.map((f) => {
                const error = rowErrors[f.id]
                const errorId = `${listId}-${f.id}-error`
                return (
                  <SalaPersonRow
                    key={f.id}
                    person={{ username: f.username, avatarInitials: f.avatarInitials, avatarColor: f.avatarColor }}
                    actions={
                      <SalaButton
                        ref={(el: HTMLButtonElement | null) => {
                          if (el) buttons.current.set(f.id, el)
                          else buttons.current.delete(f.id)
                        }}
                        variant="secondary"
                        aria-label={t('sala.inviteNamed', { username: f.username })}
                        aria-describedby={error ? errorId : undefined}
                        loading={busyId === f.id}
                        loadingLabel={tc('loading')}
                        onClick={() => void invite(f)}
                        className="w-full sm:w-auto"
                      >
                        {t('invite')}
                      </SalaButton>
                    }
                  >
                    {error ? (
                      <p id={errorId} className="w-full sala-type-small text-sala-danger">
                        {error}
                      </p>
                    ) : null}
                  </SalaPersonRow>
                )
              })}
            </ul>
          ) : null}
        </div>
      </SalaDialog>
    </>
  )
}
