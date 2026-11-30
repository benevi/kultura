'use client'

// ============================================================
// KULTURA — Buscar personas en Amigos de «Sala» (fase 8.5 AM3)
//
// - Campo con etiqueta a la vista («Nombre de usuario») y la pista de que
//   hacen falta 2 letras. Con menos no se pide nada ni se dice «nadie»: el
//   campo dice que faltan letras y se queda con el foco.
// - El resultado se anuncia («3 personas» / «Nadie con ese nombre») en una
//   región que existe desde el principio; el foco se queda en el campo.
// - Cada resultado dice su estado real con texto y lleva su acción:
//   «Añadir amigo», «Solicitud enviada» con «Cancelar solicitud», «Te ha
//   enviado una solicitud» con «Aceptar», o «Sois amigos». El estado sale de
//   las listas de la página (quien lo usa da `relationOf`), así que lo que se
//   hace aquí se ve también en las listas y al revés. Las acciones son las de
//   `useFriendshipActions`, como en el perfil.
// - Errores como en AM0b: se ven en su sitio y se anuncian, y el foco no se
//   pierde (tras una acción va al botón que queda o al estado). La búsqueda
//   fallida lleva «Reintentar»; una acción fallida en un resultado no: su
//   propio botón sigue ahí (y con el foco), y dos botones que hacen lo mismo
//   sobran.
// - Los bloqueados ya no llegan (#342).
// ============================================================

import { useEffect, useId, useRef, useState } from 'react'
import { useTranslations } from 'next-intl'
import { SalaButton } from '@/components/sala/SalaButton'
import { SalaInput } from '@/components/sala/SalaInput'
import { SalaNotice } from '@/components/sala/SalaNotice'
import { SalaPersonRow } from '@/components/sala/SalaPersonRow'
import {
  useFriendshipActions,
  type FriendshipAction,
  type FriendshipRelation,
} from '@/components/social/useFriendshipActions'
import { apiFetch } from '@/lib/api/client'

/** Lo mínimo para buscar (la API devuelve `[]` con menos). */
export const MIN_SEARCH_LENGTH = 2

export interface FoundUser {
  id: string
  username: string
  avatar_color: string
  avatar_initials: string
}

export interface SalaFriendSearchProps {
  /** El estado de la relación con cada persona, sacado de las listas. */
  relationOf: (userId: string) => FriendshipRelation
  /** Una acción salió bien: quien lo usa actualiza sus listas. */
  onRelationChange: (user: FoundUser, next: FriendshipRelation, action: FriendshipAction) => void
}

export function SalaFriendSearch({ relationOf, onRelationChange }: SalaFriendSearchProps) {
  const t = useTranslations('friends')
  const te = useTranslations('errors')
  const titleId = useId()
  const inputRef = useRef<HTMLInputElement>(null)
  const [query, setQuery] = useState('')
  const [tooShort, setTooShort] = useState(false)
  const [searching, setSearching] = useState(false)
  const [failed, setFailed] = useState(false)
  const [results, setResults] = useState<FoundUser[] | null>(null)
  const [summary, setSummary] = useState('')

  async function search() {
    const q = query.trim()
    if (q.length < MIN_SEARCH_LENGTH) {
      setTooShort(true)
      inputRef.current?.focus()
      return
    }
    setTooShort(false)
    setSearching(true)
    setFailed(false)
    setSummary('')
    try {
      const users = await apiFetch<FoundUser[]>(`/api/users/search?q=${encodeURIComponent(q)}`)
      setResults(users)
      setSummary(users.length === 0 ? t('noUserFound') : t('sala.resultsCount', { count: users.length }))
    } catch {
      setResults(null)
      setFailed(true)
    } finally {
      setSearching(false)
    }
  }

  return (
    <section aria-labelledby={titleId} data-sala-friends-search="">
      <h2 id={titleId} className="mb-4 sala-type-data [overflow-wrap:anywhere]">
        {t('sala.searchTitle')}
      </h2>
      <form
        role="search"
        aria-labelledby={titleId}
        noValidate
        className="flex max-w-xl flex-col items-start gap-3"
        onSubmit={(e) => {
          e.preventDefault()
          void search()
        }}
      >
        <SalaInput
          ref={inputRef}
          type="search"
          label={t('sala.searchLabel')}
          hint={t('sala.searchHint')}
          error={tooShort ? t('sala.searchTooShort') : undefined}
          value={query}
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          maxLength={40}
          onChange={(e) => {
            setQuery(e.target.value)
            if (tooShort && e.target.value.trim().length >= MIN_SEARCH_LENGTH) setTooShort(false)
          }}
          fieldClassName="w-full"
        />
        {/* Debajo del campo: la pista y el error cambian su alto. */}
        <SalaButton type="submit" variant="primary" loading={searching} loadingLabel={t('sala.searching')}>
          {t('search')}
        </SalaButton>
      </form>

      {/* Lo que se encontró (o que no), y el error, en regiones que ya existían. */}
      <p role="status" className="sr-only">{summary}</p>
      <p role="alert" className="sr-only">{failed ? t('searchError') : ''}</p>

      {failed ? (
        <SalaNotice
          tone="error"
          live="off"
          className="mt-4"
          action={
            <SalaButton variant="secondary" onClick={() => void search()} loading={searching} loadingLabel={t('sala.searching')}>
              {te('tryAgain')}
            </SalaButton>
          }
        >
          {t('searchError')}
        </SalaNotice>
      ) : null}

      {results && results.length === 0 ? (
        <p className="mt-4 sala-type-text text-sala-ink-secondary">{t('noUserFound')}</p>
      ) : null}

      {results && results.length > 0 ? (
        <ul role="list" aria-label={t('sala.resultsLabel')} className="mt-4 flex list-none flex-col gap-1">
          {results.map((u) => (
            <SalaFriendSearchResult
              key={u.id}
              user={u}
              relation={relationOf(u.id)}
              onChange={(next, action) => onRelationChange(u, next, action)}
            />
          ))}
        </ul>
      ) : null}
    </section>
  )
}

interface ResultProps {
  user: FoundUser
  relation: FriendshipRelation
  onChange: (next: FriendshipRelation, action: FriendshipAction) => void
}

/** Una persona encontrada: su estado con texto y su acción. */
export function SalaFriendSearchResult({ user, relation, onChange }: ResultProps) {
  const t = useTranslations('friends')
  const tc = useTranslations('common')
  const buttonRef = useRef<HTMLButtonElement>(null)
  const stateRef = useRef<HTMLSpanElement>(null)
  const moveFocus = useRef(false)

  // Sin «Reintentar» en el aviso: el texto pide volver a usar el botón de la
  // acción, que sigue ahí (el perfil, que sí lo lleva, usa los del hook).
  const AGAIN: Partial<Record<FriendshipAction, string>> = {
    send: t('sala.sendErrorAgain'),
    accept: t('sala.acceptErrorAgain'),
    cancel: t('sala.cancelErrorAgain'),
  }

  const { run, busy, failed, announce } = useFriendshipActions({
    targetUserId: user.id,
    relation,
    onChange,
    onSuccess: () => {
      moveFocus.current = true
    },
  })

  // Tras una acción el botón pulsado ya no está: el foco va al que queda o,
  // si no hay, al texto del estado.
  useEffect(() => {
    if (!moveFocus.current) return
    moveFocus.current = false
    ;(buttonRef.current ?? stateRef.current)?.focus()
  })

  // Si la acción falla, su botón sigue ahí: el foco se queda (o vuelve) en él,
  // y el error se anuncia en la región de alerta de abajo.
  useEffect(() => {
    if (failed) buttonRef.current?.focus()
  }, [failed])

  const failedMessage = failed ? (AGAIN[failed.action] ?? failed.message) : ''

  const loading = (action: FriendshipAction) => ({ loading: busy === action, loadingLabel: tc('loading') })
  const { status, friendshipId } = relation

  let stateText: string | null = null
  if (status === 'pending_sent') stateText = t('requestSentNotice')
  else if (status === 'pending_received') stateText = t('requestReceived')
  else if (status === 'accepted') stateText = t('youAreFriends')

  let action: React.ReactNode = null
  if (status === 'none') {
    action = (
      <SalaButton
        ref={buttonRef}
        variant="primary"
        aria-label={t('sala.addNamed', { username: user.username })}
        onClick={() => void run('send')}
        {...loading('send')}
      >
        {t('addFriend')}
      </SalaButton>
    )
  } else if (status === 'pending_sent' && friendshipId) {
    action = (
      <SalaButton
        ref={buttonRef}
        variant="secondary"
        aria-label={t('sala.cancelNamed', { username: user.username })}
        onClick={() => void run('cancel')}
        {...loading('cancel')}
      >
        {t('cancelRequest')}
      </SalaButton>
    )
  } else if (status === 'pending_received' && friendshipId) {
    action = (
      <SalaButton
        ref={buttonRef}
        variant="primary"
        aria-label={t('sala.acceptNamed', { username: user.username })}
        onClick={() => void run('accept')}
        {...loading('accept')}
      >
        {t('accept')}
      </SalaButton>
    )
  }

  return (
    <SalaPersonRow
      data-sala-search-result={status}
      person={{ username: user.username, avatarInitials: user.avatar_initials, avatarColor: user.avatar_color }}
      note={
        stateText ? (
          <span ref={stateRef} tabIndex={-1} className="outline-none sala-focused:sala-focus">
            {stateText}
          </span>
        ) : null
      }
      actions={action}
    >
      <p role="status" className="sr-only">{announce}</p>
      <p role="alert" className="sr-only">{failedMessage}</p>
      {failed ? (
        <SalaNotice tone="error" live="off" className="w-full">
          {failedMessage}
        </SalaNotice>
      ) : null}
    </SalaPersonRow>
  )
}
