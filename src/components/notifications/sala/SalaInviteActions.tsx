'use client'

// ============================================================
// KULTURA — Aceptar o rechazar una invitación a grupo en «Sala» (fase 8.5 Av2)
// - `SalaButton` primario y secundario; mientras guarda, los dos con
//   `aria-disabled` (no `disabled`: el foco no cae al `body`, A13).
// - El resultado es un `SalaNotice` sin `role` que recibe el foco: se lee una
//   sola vez (A14). Un fallo que se puede reintentar deja los botones, lo dice
//   con un aviso de error y el foco sigue en el botón.
// - Ya respondida (en otra visita): «Ya respondida» y «Abrir {grupo}» si ya
//   se puede (A20).
// - El nombre de los botones lleva el del grupo. Un nombre accesible es
//   texto plano: ahí el `lang` no llega (límite aceptado de A16).
// ============================================================

import { useEffect, useRef, useState } from 'react'
import { useTranslations } from 'next-intl'
import { useRouter } from '@/i18n/navigation'
import { SalaButton } from '@/components/sala/SalaButton'
import { SalaNotice } from '@/components/sala/SalaNotice'
import { SalaLink } from '@/components/sala/SalaLink'
import { respondToGroupInvitation } from '@/lib/groups/client'
import { ApiError } from '@/lib/api/client'
import { SLOT, aroundSlot, type PhraseText } from './notification-phrase'

type Outcome = 'accepted' | 'rejected' | 'resolved' | 'gone'

/** La frase con el nombre del grupo en su sitio y con su `lang` (A16). */
function withGroup(text: string, group: PhraseText) {
  const [before, after] = aroundSlot(text)
  return (
    <>
      {before}
      <span lang={group.lang ?? undefined}>{group.text}</span>
      {after}
    </>
  )
}

export function SalaInviteActions({
  invitationId,
  group,
  groupHref,
  pending,
}: {
  invitationId: string
  group: PhraseText | null
  groupHref: string | null
  pending: boolean
}) {
  const t = useTranslations('notifications')
  const router = useRouter()
  const [saving, setSaving] = useState<'accept' | 'reject' | null>(null)
  const [outcome, setOutcome] = useState<Outcome | null>(null)
  const [error, setError] = useState(false)
  const outcomeRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (outcome) outcomeRef.current?.focus()
  }, [outcome])

  async function respond(action: 'accept' | 'reject') {
    if (saving) return
    setSaving(action)
    setError(false)
    try {
      await respondToGroupInvitation(invitationId, action)
      setOutcome(action === 'accept' ? 'accepted' : 'rejected')
      router.refresh()
    } catch (err) {
      // Ya respondida en otra pestaña, o borrada: nada que reintentar.
      if (err instanceof ApiError && err.code === 'conflict') setOutcome('resolved')
      else if (err instanceof ApiError && err.code === 'not_found') setOutcome('gone')
      else setError(true)
    } finally {
      setSaving(null)
    }
  }

  if (outcome) {
    const text =
      outcome === 'accepted'
        ? group ? withGroup(t('inviteAcceptedNamed', { group: SLOT }), group) : t('inviteAccepted')
        : outcome === 'rejected'
          ? group ? withGroup(t('inviteRejectedNamed', { group: SLOT }), group) : t('inviteRejected')
          : outcome === 'resolved'
            ? t('inviteResolved')
            : t('inviteGone')
    return (
      <SalaNotice
        ref={outcomeRef}
        tabIndex={-1}
        live="off"
        tone={outcome === 'accepted' || outcome === 'rejected' ? 'success' : 'warning'}
        data-sala-invite-outcome={outcome}
        className="mt-3 outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sala-ink"
      >
        {text}
      </SalaNotice>
    )
  }

  if (!pending) {
    return (
      <p data-sala-invite-answered="" className="mt-2 flex flex-wrap items-baseline gap-x-4 gap-y-1 sala-type-small text-sala-ink-secondary">
        <span>{t('sala.answered')}</span>
        {groupHref && group ? (
          <SalaLink href={groupHref}>{withGroup(t('sala.openGroup', { group: SLOT }), group)}</SalaLink>
        ) : null}
      </p>
    )
  }

  const busy = saving !== null
  return (
    <div className="mt-3">
      <div className="flex flex-wrap gap-2">
        <SalaButton
          variant="primary"
          className="w-full sm:w-auto"
          loading={saving === 'accept'}
          loadingLabel={t('sala.accepting')}
          aria-label={group ? t('acceptInvite', { group: group.text }) : undefined}
          aria-disabled={busy || undefined}
          onClick={() => respond('accept')}
        >
          {t('accept')}
        </SalaButton>
        <SalaButton
          variant="secondary"
          className="w-full sm:w-auto"
          loading={saving === 'reject'}
          loadingLabel={t('sala.rejecting')}
          aria-label={group ? t('rejectInvite', { group: group.text }) : undefined}
          aria-disabled={busy || undefined}
          onClick={() => respond('reject')}
        >
          {t('reject')}
        </SalaButton>
      </div>
      {/* La región existe antes del fallo: un `alert` que nace ya con texto no
          siempre se anuncia (VoiceOver en iOS). El foco sigue en el botón. */}
      <div role="alert">
        {error ? (
          <SalaNotice tone="error" live="off" className="mt-3">
            {t('inviteActionError')}
          </SalaNotice>
        ) : null}
      </div>
    </div>
  )
}
