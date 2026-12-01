'use client'

// ============================================================
// KULTURA — «Vetados» de un grupo en «Sala» (fase 8.5 G6, bandera SALA_GRUPOS)
// Solo la ve el dueño, debajo de «Miembros».
//
// - `h2` «Vetados» con el número aparte y una línea que explica qué es un
//   veto (quien expulsas no vuelve a entrar solo).
// - Un `ul role="list"` de `SalaPersonRow`: @nombre como único enlace y
//   «Permitir volver» (nombre accesible «Permitir volver a @x»). Sin
//   confirmación: no borra nada y se deshace expulsando otra vez.
// - Al permitir, la fila se va, el foco a la siguiente (o la anterior, o el
//   `h2`) y se anuncia. Si falla, el error en un `alert` y el foco se queda.
// - Sin vetos: «No has vetado a nadie.». Si no se pudieron leer, el aviso con
//   «Reintentar».
//
// Solo se carga con `next/dynamic` (`SalaGroupBansLazy`).
// ============================================================

import '@/styles/sala/tokens.css'
import '@/styles/sala/fonts.css'

import { useEffect, useId, useRef, useState } from 'react'
import { useTranslations } from 'next-intl'
import { useRouter } from '@/i18n/navigation'
import { SalaButton } from '@/components/sala/SalaButton'
import { SalaNotice } from '@/components/sala/SalaNotice'
import { SalaPersonRow } from '@/components/sala/SalaPersonRow'
import { ApiError } from '@/lib/api/client'
import { liftGroupBan } from '@/lib/groups/client'

export interface SalaGroupBan {
  userId: string
  username: string
  avatarColor: string | null
  avatarInitials: string | null
}

export interface SalaGroupBansProps {
  groupId: string
  /** Los vetados (del más reciente al más antiguo); null si no se pudieron leer. */
  initialBans: SalaGroupBan[] | null
}

export function SalaGroupBans({ groupId, initialBans }: SalaGroupBansProps) {
  const t = useTranslations('groups')
  const tc = useTranslations('common')
  const te = useTranslations('errors')
  const router = useRouter()
  const uid = useId()
  const headingId = `${uid}-bans`
  const hintId = `${uid}-bans-hint`

  const [bans, setBans] = useState(initialBans ?? [])
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [announce, setAnnounce] = useState('')
  const [focusTo, setFocusTo] = useState<string | null | undefined>(undefined)

  const headingRef = useRef<HTMLHeadingElement>(null)
  const listRef = useRef<HTMLUListElement>(null)

  // Tras expulsar en «Miembros» la página se vuelve a pintar con el veto nuevo.
  useEffect(() => {
    if (initialBans) setBans(initialBans)
  }, [initialBans])

  useEffect(() => {
    if (focusTo === undefined) return
    const next = focusTo ? listRef.current?.querySelector<HTMLElement>(`[data-sala-ban="${CSS.escape(focusTo)}"] button`) : null
    ;(next ?? headingRef.current)?.focus()
    setFocusTo(undefined)
  }, [focusTo, bans])

  async function lift(ban: SalaGroupBan) {
    if (busy) return
    setBusy(ban.userId)
    setError('')
    setAnnounce('')
    try {
      await liftGroupBan(groupId, ban.userId)
    } catch (err) {
      // 404: ya no estaba vetado (otra pestaña): la fila sobra igual.
      if (!(err instanceof ApiError && err.status === 404)) {
        setError(t('sala.unbanError'))
        setBusy(null)
        return
      }
    }
    const i = bans.findIndex((b) => b.userId === ban.userId)
    const next = (bans[i + 1] ?? bans[i - 1])?.userId ?? null
    setBans((prev) => prev.filter((b) => b.userId !== ban.userId))
    setFocusTo(next)
    setAnnounce(t('sala.unbannedNamed', { username: `@${ban.username}` }))
    setBusy(null)
  }

  return (
    <section data-sala-group-bans="" aria-labelledby={headingId} aria-describedby={hintId} className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h2
          ref={headingRef}
          id={headingId}
          tabIndex={-1}
          className="flex flex-wrap items-baseline gap-x-3 sala-type-data outline-none [overflow-wrap:anywhere] sala-focused:sala-focus"
        >
          <span>{t('sala.bansTitle')}</span>{' '}
          {initialBans ? (
            <span data-sala-bans-count="" className="sala-type-small text-sala-ink-secondary">
              {bans.length}
            </span>
          ) : null}
        </h2>
        <p id={hintId} className="sala-type-small text-sala-ink-secondary">
          {t('sala.bansHint')}
        </p>
      </div>

      <p role="status" className="sr-only" data-sala-bans-status="">
        {announce}
      </p>

      {!initialBans ? (
        <SalaNotice
          tone="error"
          live="off"
          action={
            <SalaButton variant="secondary" onClick={() => router.refresh()}>
              {te('tryAgain')}
            </SalaButton>
          }
        >
          {t('sala.bansError')}
        </SalaNotice>
      ) : bans.length === 0 ? (
        <p className="sala-type-text text-sala-ink-secondary">{t('sala.bansEmpty')}</p>
      ) : (
        <ul ref={listRef} role="list" aria-labelledby={headingId} className="flex flex-col gap-px">
          {bans.map((b) => (
            <SalaPersonRow
              key={b.userId}
              data-sala-ban={b.userId}
              person={{ username: b.username, avatarInitials: b.avatarInitials ?? '', avatarColor: b.avatarColor ?? undefined }}
              actions={
                <SalaButton
                  variant="quiet"
                  loading={busy === b.userId}
                  loadingLabel={tc('loading')}
                  aria-label={t('sala.unbanNamed', { username: `@${b.username}` })}
                  onClick={() => void lift(b)}
                >
                  {t('sala.unban')}
                </SalaButton>
              }
            />
          ))}
        </ul>
      )}

      <p role="alert" className="sala-type-small text-sala-danger empty:hidden">
        {error}
      </p>
    </section>
  )
}
