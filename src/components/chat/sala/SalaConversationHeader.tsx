'use client'

// ============================================================
// KULTURA — Cabecera de una conversación en «Sala» (fase 8.5 C3, bandera SALA_CHAT)
//
// - «Volver a mensajes» (48 px, con nombre), el avatar (adorno) y el `h1`
//   «@nombre» (C7: antes no había `h1`). Si el otro salió, el `h1` lo dice.
// - «Opciones» abre debajo, en el flujo (no flota ni tapa los mensajes), lo
//   que se puede hacer: ver su perfil (el enlace va aparte del `h1`),
//   denunciar (`ReportButton` de «Sala»), bloquear y salir. Es un botón con
//   `aria-expanded`; Escape lo cierra y devuelve el foco a «Opciones».
// - Bloquear y Salir preguntan con `SalaConfirmDialog` (Cancelar primero, el
//   nombre en el título). Si bloquear falla, el error se queda en el diálogo.
// - El bloqueo llega del servidor (C19, [Q3] a): si ya le has bloqueado no se
//   vuelve a ofrecer «Bloquear»; se dice y se dice dónde desbloquear (Amigos).
//   Al bloquear aquí pasa lo mismo, se anuncia y el foco vuelve a «Opciones».
// ============================================================

import { useId, useRef, useState } from 'react'
import { useTranslations } from 'next-intl'
import { Link, useRouter } from '@/i18n/navigation'
import { cn } from '@/lib/utils/index'
import { Avatar } from '@/components/ui/Avatar'
import { SalaButton } from '@/components/sala/SalaButton'
import { SalaConfirmDialog } from '@/components/sala/SalaConfirmDialog'
import { SalaLink } from '@/components/sala/SalaLink'
import { salaButtonClasses } from '@/components/sala/sala-button-classes'
import { ReportButton } from '@/components/social/ReportButton'
import { blockUser, leaveConversation } from '@/lib/social/actions'
import { createLogger } from '@/lib/logger'
import type { OtherUser } from '@/app/[locale]/(app)/chat/[id]/_components/conversation'

const log = createLogger('SalaConversationHeader')

export interface SalaConversationHeaderProps {
  conversationId: string
  /** `null`: el otro salió de la conversación. */
  otherUser: OtherUser | null
  /** Ya le he bloqueado (del servidor). */
  blocked: boolean
  /** Acabo de bloquearle: ya no se puede escribir. */
  onBlocked: () => void
}

export function SalaConversationHeader({ conversationId, otherUser, blocked: initialBlocked, onBlocked }: SalaConversationHeaderProps) {
  const t = useTranslations('chat')
  const tm = useTranslations('moderation')
  const tc = useTranslations('common')
  const router = useRouter()
  const panelId = useId()
  const optionsRef = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  const [blocked, setBlocked] = useState(initialBlocked)
  const [confirm, setConfirm] = useState<'block' | 'leave' | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [announce, setAnnounce] = useState('')

  const username = otherUser?.username ?? null

  function ask(what: 'block' | 'leave') {
    setError(null)
    setConfirm(what)
  }

  function cancel() {
    if (busy) return
    setConfirm(null)
    setError(null)
  }

  async function block() {
    if (!otherUser) return
    setBusy(true)
    setError(null)
    try {
      await blockUser(otherUser.id)
      setBlocked(true)
      setConfirm(null)
      setAnnounce(t('sala.blockedNotice', { username: otherUser.username }))
      onBlocked()
    } catch (err) {
      log.error('Block failed', { err })
      setError(tm('blockError'))
    } finally {
      setBusy(false)
    }
  }

  async function leave() {
    setBusy(true)
    setError(null)
    try {
      await leaveConversation(conversationId)
      router.push('/chat')
    } catch (err) {
      log.error('Leave failed', { err })
      setError(t('sala.leaveError'))
      setBusy(false)
    }
  }

  return (
    <header data-sala-chat-header="" className="border-b-2 border-sala-border bg-sala-panel">
      <div className="flex min-h-16 items-center gap-3 px-2 py-2 sm:px-4">
        <Link
          href="/chat"
          aria-label={t('backToChats')}
          className={salaButtonClasses('quiet', 'w-12 shrink-0 px-0')}
        >
          <span className="inline-flex">
            <svg aria-hidden="true" width="20" height="20" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path d="M19 12H5M12 19l-7-7 7-7" />
            </svg>
          </span>
        </Link>
        {otherUser ? (
          <span aria-hidden="true" className="shrink-0">
            <Avatar initials={otherUser.avatar_initials} color={otherUser.avatar_color} size="sm" />
          </span>
        ) : null}
        <h1 className="min-w-0 flex-1 sala-type-label [overflow-wrap:anywhere]">
          {username ? `@${username}` : t('sala.otherLeft')}
        </h1>
        <SalaButton
          ref={optionsRef}
          variant="secondary"
          aria-expanded={open}
          aria-controls={panelId}
          aria-label={username ? t('sala.optionsWith', { username }) : undefined}
          onClick={() => setOpen((v) => !v)}
          className="shrink-0 px-4"
          data-sala-chat-options-toggle=""
        >
          {t('sala.options')}
        </SalaButton>
      </div>

      {/* Lo que pasa, en una región que existe desde el principio. */}
      <p role="status" className="sr-only" data-sala-chat-header-live="">
        {announce}
      </p>

      <div
        id={panelId}
        hidden={!open}
        data-sala-chat-options=""
        onKeyDown={(e) => {
          if (e.key === 'Escape' && !confirm) {
            e.stopPropagation()
            setOpen(false)
            optionsRef.current?.focus()
          }
        }}
        // `hidden` y `flex` pesan lo mismo: la clase solo abierta.
        className={cn(open && 'flex', 'flex-wrap items-start gap-3 border-t-2 border-sala-border px-4 py-3')}
      >
        {otherUser ? (
          <SalaLink href={`/profile/${otherUser.username}`} variant="standalone" className="min-h-sala-target">
            {t('sala.viewProfile', { username: otherUser.username })}
          </SalaLink>
        ) : null}
        {otherUser ? (
          <ReportButton
            targetType="user"
            targetId={otherUser.id}
            contextLabel={otherUser.username}
            skin="sala"
            closeLabel={tc('close')}
          />
        ) : null}
        {otherUser && !blocked ? (
          <SalaButton variant="secondary" onClick={() => ask('block')}>
            {t('sala.block', { username: otherUser.username })}
          </SalaButton>
        ) : null}
        <SalaButton variant="secondary" onClick={() => ask('leave')}>
          {t('sala.leave')}
        </SalaButton>
        {otherUser && blocked ? (
          <p data-sala-chat-blocked="" className="w-full sala-type-small text-sala-ink-secondary [overflow-wrap:anywhere]">
            {t('sala.blockedNotice', { username: otherUser.username })}{' '}
            <SalaLink href="/friends">{t('sala.unblockInFriends')}</SalaLink>
          </p>
        ) : null}
      </div>

      <SalaConfirmDialog
        open={confirm === 'block'}
        title={t('sala.blockTitle', { username: username ?? '' })}
        message={tm('blockConfirmBody')}
        confirmLabel={tm('block')}
        cancelLabel={tm('cancel')}
        danger
        loading={busy && confirm === 'block'}
        loadingLabel={t('sala.blocking')}
        error={confirm === 'block' ? error : null}
        finalFocusRef={optionsRef}
        onConfirm={() => void block()}
        onCancel={cancel}
      />
      <SalaConfirmDialog
        open={confirm === 'leave'}
        title={username ? t('sala.leaveTitle', { username }) : t('sala.leaveTitleLeft')}
        message={username ? t('sala.leaveBody', { username }) : t('sala.leaveBodyLeft')}
        confirmLabel={t('sala.leave')}
        cancelLabel={tm('cancel')}
        danger
        loading={busy && confirm === 'leave'}
        loadingLabel={t('sala.leaving')}
        error={confirm === 'leave' ? error : null}
        finalFocusRef={optionsRef}
        onConfirm={() => void leave()}
        onCancel={cancel}
      />
    </header>
  )
}
