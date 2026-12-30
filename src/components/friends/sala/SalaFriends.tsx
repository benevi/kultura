'use client'

// ============================================================
// KULTURA — /friends en «Sala» (fase 8.5 AM1, bandera SALA_AMIGOS)
// El armazón de Amigos: `h1` «Amigos» y un `h2` por sección.
//
// - **Solicitudes recibidas**: «Aceptar» y «Rechazar» (el nombre accesible
//   dice a quién). Solo una aceptada pasa a «Mis amigos».
// - **Solicitudes enviadas** (P6): «Cancelar solicitud», sin confirmar (se
//   puede volver a enviar).
// - **Mis amigos**, por orden alfabético (P8), con «Dejar de ser amigos»
//   confirmado en un `SalaConfirmDialog` con los textos del perfil (P9).
// - Las secciones de solicitudes solo salen si hay alguna; el número va al
//   lado del `h2`, fuera de su nombre (la lista ya dice cuántas filas tiene).
// - Vacío: `SalaBlockState` dentro de «Mis amigos».
// - Foco y errores como en AM0b: tras cada acción el foco va a la fila que
//   ocupa el hueco (o a la anterior) y, si la lista se queda vacía, al `h2`
//   de «Mis amigos». El resultado se anuncia en un `role="status"`; un error
//   se dice en una región que ya existía y se ve en la fila con «Reintentar»,
//   sin mover el foco del botón pulsado.
// - Si no se pudieron leer las solicitudes, un aviso con «Reintentar».
//
// - **Invitar** (AM2): «Invitar amigos» (`InviteLinkButton`: hoja de
//   compartir si el navegador la tiene; si no, copia el enlace y lo anuncia)
//   y «Ver código QR» (P3), que se genera en el navegador y solo se descarga
//   al pulsar. El enlace no sale a ningún tercero.
//
// - **Buscar** (AM3, `SalaFriendSearch`): cada resultado con su estado real,
//   sacado de estas listas; lo que se hace en un resultado se ve en las
//   listas (y al revés).
//
// - **Personas bloqueadas** (AM4, B17): pedidas en el servidor con la página
//   (antes llegaban tarde, desde el cliente, y su error se callaba). Solo sale
//   si hay alguna o si no se pudieron leer (aviso con «Reintentar»).
//   «Desbloquear a @x» sin confirmar (la amistad no vuelve sola). Tras
//   desbloquear, el foco va a la fila que ocupa el hueco o, si ya no queda
//   nadie, al `h2` de la sección, que dice que ya no hay nadie. Si falla, el
//   aviso de la fila remite a «Desbloquear» (sin un «Reintentar» que lo repita)
//   y el foco se queda en el botón.
// - **Grupos** (P4): un `SalaLink` discreto en la cabecera hasta que la barra
//   de «Sala» lleve a Grupos.
//
// Solo se carga con `next/dynamic` (`SalaFriendsLazy`): con la bandera
// apagada Amigos no descarga su código ni sus hojas.
// ============================================================

import '@/styles/sala/tokens.css'
import '@/styles/sala/fonts.css'

import { useEffect, useId, useMemo, useRef, useState } from 'react'
import dynamic from 'next/dynamic'
import { useLocale, useTranslations } from 'next-intl'
import { useRouter } from '@/i18n/navigation'
import { SalaBlockState } from '@/components/sala/SalaBlockState'
import { SalaButton } from '@/components/sala/SalaButton'
import { SalaConfirmDialog } from '@/components/sala/SalaConfirmDialog'
import { SalaNotice } from '@/components/sala/SalaNotice'
import { SalaPersonRow } from '@/components/sala/SalaPersonRow'
import { SalaLink } from '@/components/sala/SalaLink'
import { PushOffer } from '@/components/push/PushOffer'
import { InviteLinkButton } from '@/components/collection/InviteLinkButton'
import { SalaFriendSearch, type FoundUser } from './SalaFriendSearch'
import type { FriendshipAction, FriendshipRelation } from '@/components/social/useFriendshipActions'
import { removeFriend, respondToFriendRequest, unblockUser } from '@/lib/social/actions'
import type { BlockedProfile } from '@/lib/social/friends'
import { offerPushInContext } from '@/lib/push/offer'
import { createLogger } from '@/lib/logger'
import type { Friendship } from '@/types/user'

const log = createLogger('SalaFriends')

// AM2 (P3): el QR y su librería solo se descargan al pulsar «Ver código QR».
const SalaInviteQrDialog = dynamic(
  () => import('./SalaInviteQrDialog').then((m) => m.SalaInviteQrDialog),
  { ssr: false }
)

type Section = 'invite' | 'received' | 'sent' | 'friends' | 'blocked'
type Action = 'accept' | 'decline' | 'cancel'

export interface SalaFriendsProps {
  friends: Friendship[]
  received: Friendship[]
  sent: Friendship[]
  /** No se pudieron leer las solicitudes: se dice, con «Reintentar». */
  pendingError: boolean
  /** El enlace de invitación entero y firmado (AM2). Sin él no se pinta «Invitar». */
  inviteUrl?: string | null
  /** AM4: a quién has bloqueado, leído en el servidor. */
  blocked?: BlockedProfile[]
  /** AM4: no se pudo leer a quién has bloqueado: se dice, con «Reintentar». */
  blockedError?: boolean
}

const NO_BLOCKED: BlockedProfile[] = []

function nameOf(f: Friendship): string {
  return f.otherUser?.username ?? ''
}

export function SalaFriends({
  friends: initialFriends,
  received: initialReceived,
  sent: initialSent,
  pendingError,
  inviteUrl,
  blocked: initialBlocked = NO_BLOCKED,
  blockedError = false,
}: SalaFriendsProps) {
  const t = useTranslations('friends')
  const tm = useTranslations('moderation')
  const tc = useTranslations('common')
  const te = useTranslations('errors')
  const locale = useLocale()
  const router = useRouter()

  const collator = useMemo(() => new Intl.Collator(locale, { sensitivity: 'base', numeric: true }), [locale])
  const sortByName = (list: Friendship[]) => [...list].sort((a, b) => collator.compare(nameOf(a), nameOf(b)))

  const [friends, setFriends] = useState(() => sortByName(initialFriends))
  const [received, setReceived] = useState(initialReceived)
  const [sent, setSent] = useState(initialSent)
  /** AM3: solicitudes enviadas desde la búsqueda cuya id no devolvió la API. */
  const [sentNoId, setSentNoId] = useState<ReadonlySet<string>>(() => new Set())
  const [busy, setBusy] = useState<{ id: string; action: Action } | null>(null)
  const [failed, setFailed] = useState<{ id: string; action: Action; message: string } | null>(null)
  const [announce, setAnnounce] = useState('')

  // «Reintentar» vuelve a leer en el servidor: si esta vez han llegado, se
  // pintan. Sin esto el aviso se iba y las solicitudes seguían sin salir.
  const [hadPendingError, setHadPendingError] = useState(pendingError)
  if (hadPendingError !== pendingError) {
    setHadPendingError(pendingError)
    if (!pendingError) {
      setReceived(initialReceived)
      setSent(initialSent)
    }
  }

  const [unfriending, setUnfriending] = useState<Friendship | null>(null)
  const [unfriendBusy, setUnfriendBusy] = useState(false)
  const [unfriendError, setUnfriendError] = useState<string | null>(null)

  /** AM4: la sección sale si al cargar había alguien (o un error) y se queda. */
  const [blocked, setBlocked] = useState(initialBlocked)
  const [hadBlockedError, setHadBlockedError] = useState(blockedError)
  if (hadBlockedError !== blockedError) {
    setHadBlockedError(blockedError)
    if (!blockedError) setBlocked(initialBlocked)
  }
  const showBlocked = initialBlocked.length > 0 || blockedError
  const [unblockBusy, setUnblockBusy] = useState<string | null>(null)
  const [unblockFailed, setUnblockFailed] = useState<string | null>(null)
  const blockedHeadingRef = useRef<HTMLHeadingElement>(null)
  /** A qué fila de bloqueados va el foco tras desbloquear (`null`: al `h2`). */
  const blockedFocusNext = useRef<string | null | undefined>(undefined)
  const unblockButtons = useRef(new Map<string, HTMLButtonElement>())

  const ids = { invite: useId(), received: useId(), sent: useId(), friends: useId(), blocked: useId() }
  /** `null` hasta la primera vez: el diálogo (y `uqr`) no se descarga antes. */
  const [qrOpen, setQrOpen] = useState<boolean | null>(null)
  const friendsHeadingRef = useRef<HTMLHeadingElement>(null)
  /** El primer botón de cada fila, por id de la amistad. */
  const firstButtons = useRef(new Map<string, HTMLButtonElement>())
  /** A dónde va el foco cuando se pinte lo que deja la acción. */
  const focusNext = useRef<string | null | undefined>(undefined)
  /** A dónde vuelve el foco al cerrar el diálogo. */
  const dialogFocusRef = useRef<HTMLElement | null>(null)

  useEffect(() => {
    if (focusNext.current === undefined) return
    const id = focusNext.current
    focusNext.current = undefined
    const target = id ? firstButtons.current.get(id) : null
    ;(target ?? friendsHeadingRef.current)?.focus()
  })

  useEffect(() => {
    if (blockedFocusNext.current === undefined) return
    const id = blockedFocusNext.current
    blockedFocusNext.current = undefined
    const target = id ? unblockButtons.current.get(id) : null
    ;(target ?? blockedHeadingRef.current)?.focus()
  })

  async function unblock(person: BlockedProfile) {
    if (unblockBusy) return
    setUnblockBusy(person.id)
    try {
      await unblockUser(person.id)
      setUnblockFailed(null)
      const i = blocked.findIndex((b) => b.id === person.id)
      blockedFocusNext.current = (blocked[i + 1] ?? blocked[i - 1])?.id ?? null
      setBlocked((prev) => prev.filter((b) => b.id !== person.id))
      setAnnounce(tm('unblockedUser', { username: `@${person.username}` }))
    } catch (err) {
      log.error('Unblock failed', { err })
      setUnblockFailed(person.id)
    } finally {
      setUnblockBusy(null)
    }
  }

  const ERROR: Record<Action, string> = {
    accept: t('acceptError'),
    decline: t('declineError'),
    cancel: t('cancelError'),
  }

  /** La fila que ocupa el hueco de `id` (o la anterior, si era la última). */
  function neighbour(list: Friendship[], id: string): string | null {
    const i = list.findIndex((f) => f.id === id)
    return (list[i + 1] ?? list[i - 1])?.id ?? null
  }

  function buttonRef(id: string) {
    return (el: HTMLButtonElement | null) => {
      if (el) firstButtons.current.set(id, el)
      else firstButtons.current.delete(id)
    }
  }

  async function run(f: Friendship, action: Action) {
    if (busy) return
    setBusy({ id: f.id, action })
    try {
      if (action === 'cancel') await removeFriend(f.id)
      else await respondToFriendRequest(f.id, action)

      setFailed(null)
      if (action === 'cancel') {
        focusNext.current = neighbour(sent, f.id)
        setSent((prev) => prev.filter((p) => p.id !== f.id))
        setAnnounce(t('requestCancelled'))
      } else {
        focusNext.current = neighbour(received, f.id)
        setReceived((prev) => prev.filter((p) => p.id !== f.id))
        if (action === 'accept') {
          setFriends((prev) => sortByName([...prev, { ...f, status: 'accepted' }]))
          setAnnounce(t('nowFriends'))
          offerPushInContext('friends')
        } else {
          setAnnounce(t('requestDeclined'))
        }
      }
    } catch (err) {
      log.error('Friends action failed', { action, err })
      setFailed({ id: f.id, action, message: ERROR[action] })
    } finally {
      setBusy(null)
    }
  }

  function askUnfriend(f: Friendship) {
    setUnfriendError(null)
    dialogFocusRef.current = firstButtons.current.get(f.id) ?? null
    setUnfriending(f)
  }

  async function confirmUnfriend() {
    if (!unfriending) return
    setUnfriendBusy(true)
    setUnfriendError(null)
    try {
      await removeFriend(unfriending.id)
      const next = neighbour(friends, unfriending.id)
      dialogFocusRef.current = (next ? firstButtons.current.get(next) : null) ?? friendsHeadingRef.current
      setFriends((prev) => prev.filter((p) => p.id !== unfriending.id))
      setAnnounce(t('unfriended'))
      setUnfriending(null)
    } catch (err) {
      log.error('Unfriend failed', { err })
      setUnfriendError(t('unfriendError'))
    } finally {
      setUnfriendBusy(false)
    }
  }

  const loading = (f: Friendship, action: Action) => ({
    loading: busy?.id === f.id && busy.action === action,
    loadingLabel: tc('loading'),
  })

  function rowError(f: Friendship) {
    if (failed?.id !== f.id) return null
    return (
      <SalaNotice
        tone="error"
        live="off"
        className="w-full"
        action={
          <SalaButton variant="secondary" onClick={() => run(f, failed.action)} {...loading(f, failed.action)}>
            {te('tryAgain')}
          </SalaButton>
        }
      >
        {failed.message}
      </SalaNotice>
    )
  }

  function sectionHeading(section: Section, title: string, count?: number) {
    return (
      <div className="mb-4 flex items-baseline gap-3">
        <h2
          id={ids[section]}
          ref={section === 'friends' ? friendsHeadingRef : section === 'blocked' ? blockedHeadingRef : undefined}
          tabIndex={section === 'friends' || section === 'blocked' ? -1 : undefined}
          className="sala-type-data outline-none [overflow-wrap:anywhere] sala-focused:sala-focus"
        >
          {title}
        </h2>
        {count !== undefined ? (
          <span aria-hidden="true" className="sala-type-small text-sala-ink-secondary">
            {count}
          </span>
        ) : null}
      </div>
    )
  }

  const name = unfriending ? nameOf(unfriending) : ''

  /** AM3: la relación con una persona encontrada, según las listas. */
  function relationOf(userId: string): FriendshipRelation {
    const is = (f: Friendship) => f.otherUser?.id === userId
    const friend = friends.find(is)
    if (friend) return { status: 'accepted', friendshipId: friend.id }
    const out = sent.find(is)
    if (out) return { status: 'pending_sent', friendshipId: out.id }
    const inc = received.find(is)
    if (inc) return { status: 'pending_received', friendshipId: inc.id }
    if (sentNoId.has(userId)) return { status: 'pending_sent' }
    return { status: 'none' }
  }

  /** AM3: una acción en la búsqueda salió bien: las listas la reflejan. */
  function onSearchChange(user: FoundUser, next: FriendshipRelation, action: FriendshipAction) {
    const otherUser = {
      id: user.id,
      username: user.username,
      avatarColor: user.avatar_color,
      avatarInitials: user.avatar_initials,
      createdAt: '',
    }
    if (action === 'send') {
      if (next.friendshipId) {
        const f: Friendship = {
          id: next.friendshipId,
          requesterId: '',
          receiverId: user.id,
          status: 'pending',
          createdAt: new Date().toISOString(),
          otherUser,
        }
        setSent((prev) => [f, ...prev])
      } else {
        setSentNoId((prev) => new Set(prev).add(user.id))
      }
    } else if (action === 'cancel') {
      setSent((prev) => prev.filter((p) => p.otherUser?.id !== user.id))
      setSentNoId((prev) => {
        const rest = new Set(prev)
        rest.delete(user.id)
        return rest
      })
    } else if (action === 'accept') {
      const f = received.find((p) => p.otherUser?.id === user.id)
      setReceived((prev) => prev.filter((p) => p.otherUser?.id !== user.id))
      if (f) setFriends((prev) => sortByName([...prev, { ...f, status: 'accepted' }]))
    }
  }

  return (
    <main data-sala-friends="" className="page-grid [&>*]:max-w-2xl py-6 md:py-8 font-sala-text text-sala-ink">
      <header className="mb-8 flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2">
        <h1 className="sala-type-heading [overflow-wrap:anywhere]">{t('title')}</h1>
        {/* P4: Grupos vivía aquí; hasta que la barra de «Sala» lleve a Grupos, un enlace discreto. */}
        <SalaLink href="/groups" variant="standalone" data-sala-friends-groups="">
          {t('groups')}
        </SalaLink>
      </header>

      {/* El resultado de cada acción y sus errores, en regiones que existen desde el principio. */}
      <p role="status" className="sr-only">{announce}</p>
      <p role="alert" className="sr-only">{failed?.message ?? (unblockFailed ? t('sala.unblockErrorAgain') : '')}</p>

      <div className="flex flex-col gap-10">
        {inviteUrl ? (
          <section aria-labelledby={ids.invite} data-sala-friends-invite="">
            {sectionHeading('invite', t('shareProfile'))}
            <p className="mb-4 max-w-prose sala-type-text text-sala-ink-secondary">{t('sala.inviteHint')}</p>
            <div className="flex flex-wrap items-start gap-3">
              <InviteLinkButton path={inviteUrl} skin="sala" />
              <SalaButton variant="secondary" onClick={() => setQrOpen(true)}>
                {t('sala.showQr')}
              </SalaButton>
            </div>
          </section>
        ) : null}

        <SalaFriendSearch relationOf={relationOf} onRelationChange={onSearchChange} />

        {pendingError ? (
          <SalaNotice
            tone="error"
            live="off"
            action={
              <SalaButton variant="secondary" onClick={() => router.refresh()}>
                {te('tryAgain')}
              </SalaButton>
            }
          >
            {t('pendingLoadError')}
          </SalaNotice>
        ) : null}

        {received.length > 0 ? (
          <section aria-labelledby={ids.received} data-sala-friends-received="">
            {sectionHeading('received', t('sala.receivedTitle'), received.length)}
            <ul role="list" aria-labelledby={ids.received} className="flex list-none flex-col gap-1">
              {received.map((f) =>
                f.otherUser ? (
                  <SalaPersonRow
                    key={f.id}
                    person={f.otherUser}
                    actions={
                      <>
                        <SalaButton
                          ref={buttonRef(f.id)}
                          variant="primary"
                          aria-label={t('sala.acceptNamed', { username: nameOf(f) })}
                          onClick={() => run(f, 'accept')}
                          {...loading(f, 'accept')}
                        >
                          {t('accept')}
                        </SalaButton>
                        <SalaButton
                          variant="secondary"
                          aria-label={t('sala.declineNamed', { username: nameOf(f) })}
                          onClick={() => run(f, 'decline')}
                          {...loading(f, 'decline')}
                        >
                          {t('decline')}
                        </SalaButton>
                      </>
                    }
                  >
                    {rowError(f)}
                  </SalaPersonRow>
                ) : null
              )}
            </ul>
          </section>
        ) : null}

        {sent.length > 0 ? (
          <section aria-labelledby={ids.sent} data-sala-friends-sent="">
            {sectionHeading('sent', t('sala.sentTitle'), sent.length)}
            <ul role="list" aria-labelledby={ids.sent} className="flex list-none flex-col gap-1">
              {sent.map((f) =>
                f.otherUser ? (
                  <SalaPersonRow
                    key={f.id}
                    person={f.otherUser}
                    actions={
                      <SalaButton
                        ref={buttonRef(f.id)}
                        variant="secondary"
                        aria-label={t('sala.cancelNamed', { username: nameOf(f) })}
                        onClick={() => run(f, 'cancel')}
                        {...loading(f, 'cancel')}
                      >
                        {t('cancelRequest')}
                      </SalaButton>
                    }
                  >
                    {rowError(f)}
                  </SalaPersonRow>
                ) : null
              )}
            </ul>
          </section>
        ) : null}

        <section aria-labelledby={ids.friends} data-sala-friends-list="">
          {sectionHeading('friends', t('myFriends'), friends.length > 0 ? friends.length : undefined)}
          {friends.length === 0 ? (
            <SalaBlockState headingLevel={3} title={t('noFriends')} description={t('sala.emptyHint')} />
          ) : (
            <ul role="list" aria-labelledby={ids.friends} className="flex list-none flex-col gap-1">
              {friends.map((f) =>
                f.otherUser ? (
                  <SalaPersonRow
                    key={f.id}
                    person={f.otherUser}
                    actions={
                      <SalaButton
                        ref={buttonRef(f.id)}
                        variant="secondary"
                        aria-label={t('sala.unfriendNamed', { username: nameOf(f) })}
                        onClick={() => askUnfriend(f)}
                      >
                        {t('unfriend')}
                      </SalaButton>
                    }
                  />
                ) : null
              )}
            </ul>
          )}
        </section>

        {showBlocked ? (
          <section aria-labelledby={ids.blocked} data-sala-friends-blocked="">
            {sectionHeading('blocked', t('sala.blockedTitle'), blocked.length > 0 ? blocked.length : undefined)}
            {blockedError ? (
              <SalaNotice
                tone="error"
                live="off"
                action={
                  <SalaButton variant="secondary" onClick={() => router.refresh()}>
                    {te('tryAgain')}
                  </SalaButton>
                }
              >
                {t('sala.blockedLoadError')}
              </SalaNotice>
            ) : blocked.length === 0 ? (
              <p className="sala-type-text text-sala-ink-secondary">{t('sala.blockedEmpty')}</p>
            ) : (
              <>
                <p className="mb-4 max-w-prose sala-type-text text-sala-ink-secondary">{tm('blockedListHint')}</p>
                <ul role="list" aria-labelledby={ids.blocked} className="flex list-none flex-col gap-1">
                  {blocked.map((b) => (
                    <SalaPersonRow
                      key={b.id}
                      person={b}
                      actions={
                        <SalaButton
                          ref={(el: HTMLButtonElement | null) => {
                            if (el) unblockButtons.current.set(b.id, el)
                            else unblockButtons.current.delete(b.id)
                          }}
                          variant="secondary"
                          aria-label={t('sala.unblockNamed', { username: b.username })}
                          onClick={() => void unblock(b)}
                          loading={unblockBusy === b.id}
                          loadingLabel={tc('loading')}
                        >
                          {tm('unblock')}
                        </SalaButton>
                      }
                    >
                      {unblockFailed === b.id ? (
                        <SalaNotice tone="error" live="off" className="w-full">
                          {t('sala.unblockErrorAgain')}
                        </SalaNotice>
                      ) : null}
                    </SalaPersonRow>
                  ))}
                </ul>
              </>
            )}
          </section>
        ) : null}
      </div>

      <SalaConfirmDialog
        open={unfriending !== null}
        title={t('unfriendConfirmTitle', { username: name })}
        message={t('unfriendConfirmBody')}
        confirmLabel={t('unfriend')}
        cancelLabel={tc('cancel')}
        danger
        loading={unfriendBusy}
        loadingLabel={tc('loading')}
        error={unfriendError}
        finalFocusRef={dialogFocusRef}
        onConfirm={() => void confirmUnfriend()}
        onCancel={() => {
          setUnfriending(null)
          setUnfriendError(null)
        }}
      />

      {inviteUrl && qrOpen !== null ? (
        <SalaInviteQrDialog open={qrOpen} onClose={() => setQrOpen(false)} url={inviteUrl} />
      ) : null}

      {/* Tras aceptar una amistad se ofrecen los avisos push, como hoy. */}
      <PushOffer />
    </main>
  )
}
