'use client'

// ============================================================
// KULTURA — Los mensajes de una conversación en «Sala» (fase 8.5 C4)
//
// - Un `role="log"` que se desplaza por dentro. No habla solo (`aria-live`
//   apagado, fase 8.5 C6): leería el mensaje entero con sus botones. Lo que
//   llega, se borra o falla se anuncia corto en la región de estado
//   («@lucia_lee: ¿Has visto Origen?»).
// - Si llegan mensajes mientras lees arriba, «N mensajes nuevos» ([Q6]): lleva
//   el foco al primero; desaparece al bajar al final.
// - Por día, un `h2` discreto («Hoy», «Ayer», «12 de noviembre», C9) y un
//   `ol` de mensajes. Cada mensaje es un `li` con quién lo escribe («@nombre»
//   a la vista en los del otro; «Tú» para el lector en los tuyos, C8), el
//   texto y la hora en `<time>`.
// - Los tuyos en tinta de «Sala», los suyos en el panel: el color no lo dice
//   solo (la autoría va en texto).
// - Acciones con nombre propio ([Q4] a, C10): «Borrar tu mensaje de las
//   20:04» y «Denunciar mensaje: @lucia_lee, 20:03». Borrar pregunta con
//   `SalaConfirmDialog`; al borrar, el foco va al mensaje siguiente o, si era
//   el último, al campo de escribir, y se anuncia.
// - «Ver mensajes anteriores» carga sin leerlos, anuncia cuántos han llegado
//   y lleva el foco al primero (C6); si ya no quedan, el botón se va pero el
//   foco no se pierde.
// - Vacío de verdad: «Aún no os habéis escrito. Saluda a @x.» (C20).
// - Lo que se está enviando dice «Enviando…»; lo que no se envió se queda en
//   su sitio con «No se ha enviado», «Reintentar» y «Descartar» (C5, [Q7]),
//   con nombre propio como borrar. Al reintentar el foco vuelve al campo; al
//   descartar, como al borrar.
// ============================================================

import { useEffect, useId, useMemo, useRef, useState, type RefObject } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import { cn } from '@/lib/utils/index'
import { SalaButton } from '@/components/sala/SalaButton'
import { SalaConfirmDialog } from '@/components/sala/SalaConfirmDialog'
import { ReportButton } from '@/components/social/ReportButton'
import { deleteMessage } from '@/lib/social/actions'
import { isTempMessage, timeLabel, type Message } from '@/app/[locale]/(app)/chat/[id]/_components/conversation'
import { groupByDay } from './messages-by-day'
import type { OlderLoaded } from './useSalaMessages'
import type { SendState } from './useSalaSend'

/** Papelera (adorno del botón de borrar). */
function TrashIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <rect x="3" y="4.5" width="18" height="3" rx="1.5" />
      <rect x="9" y="2" width="6" height="3" rx="1.5" />
      <path d="M5.5 9h13l-1.1 11.1A2 2 0 0 1 15.4 22H8.6a2 2 0 0 1-2-1.9z" />
    </svg>
  )
}

export interface SalaMessageListProps {
  conversationId: string
  currentUserId: string
  /** El otro; `null` si salió. */
  otherUsername: string | null
  messages: Message[]
  loading: boolean
  loadError: boolean
  hasMore: boolean
  loadingOlder: boolean
  olderError: boolean
  older: OlderLoaded | null
  onLoadOlder: () => void
  onDeleted: (id: string) => void
  /** A dónde va el foco si se borra el último mensaje: el campo de escribir. */
  composerRef: RefObject<HTMLElement | null>
  logRef: RefObject<HTMLDivElement | null>
  bottomRef: RefObject<HTMLDivElement | null>
  /** Estado de los tuyos aún sin id del servidor (C5). */
  pending?: Record<string, SendState>
  onRetry?: (id: string) => void
  onDiscard?: (id: string) => void
  /** Algo que decir en la región de estado (C6); `seq` cambia con cada aviso. */
  notice?: { text: string; seq: number } | null
  /** Mensajes del otro que han llegado mientras se leía arriba ([Q6]). */
  unseen?: { count: number; firstId: string } | null
  onSeen?: () => void
}

export function SalaMessageList({
  conversationId,
  currentUserId,
  otherUsername,
  messages,
  loading,
  loadError,
  hasMore,
  loadingOlder,
  olderError,
  older,
  onLoadOlder,
  onDeleted,
  composerRef,
  logRef,
  bottomRef,
  pending = {},
  onRetry,
  onDiscard,
  notice = null,
  unseen = null,
  onSeen,
}: SalaMessageListProps) {
  const t = useTranslations('chat')
  const tm = useTranslations('moderation')
  const tc = useTranslations('common')
  const locale = useLocale()
  const uid = useId()
  const [confirm, setConfirm] = useState<Message | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState<string | null>(null)
  const [status, setStatus] = useState('')
  const afterDeleteRef = useRef<HTMLElement | null>(null)

  const groups = useMemo(() => groupByDay(messages, locale), [messages, locale])

  const itemOf = (id: string) =>
    logRef.current?.querySelector<HTMLElement>(`[data-sala-message="${CSS.escape(id)}"]`) ?? null

  // «Ver anteriores»: se dice cuántos y el foco va al primero de los nuevos.
  useEffect(() => {
    if (!older) return
    setStatus(t('sala.olderLoaded', { count: older.count }))
    if (older.firstId) itemOf(older.firstId)?.focus({ preventScroll: false })
    // eslint-disable-next-line react-hooks/exhaustive-deps -- solo cuando llega una página
  }, [older])

  // Avisos de fuera (C6): lo que llega, lo que el otro borra, lo que falla.
  useEffect(() => {
    if (notice) setStatus(notice.text)
  }, [notice])

  /** «N mensajes nuevos»: el foco al primero (lo trae a la vista) ([Q6]). */
  function showUnseen() {
    if (!unseen) return
    itemOf(unseen.firstId)?.focus()
    onSeen?.()
  }

  /** A dónde va el foco si `id` deja de estar: el siguiente o el campo de escribir. */
  function focusTargetWithout(id: string): HTMLElement | null {
    const index = messages.findIndex((m) => m.id === id)
    const next = messages.slice(index + 1).find((m) => !isTempMessage(m))
    return (next && itemOf(next.id)) || composerField()
  }

  const composerField = () => composerRef.current?.querySelector<HTMLElement>('input, textarea') ?? null

  function retry(id: string) {
    onRetry?.(id)
    composerField()?.focus()
  }

  function discard(id: string) {
    const target = focusTargetWithout(id)
    onDiscard?.(id)
    target?.focus()
  }

  async function confirmDelete() {
    if (!confirm) return
    const id = confirm.id
    setDeleting(true)
    setDeleteError(null)
    try {
      await deleteMessage(conversationId, id)
    } catch {
      setDeleteError(tm('deleteMessageError'))
      setDeleting(false)
      return
    }
    // El botón que abrió el diálogo se va con el mensaje: el diálogo devuelve
    // el foco aquí (C10).
    afterDeleteRef.current = focusTargetWithout(id)
    onDeleted(id)
    setDeleting(false)
    setConfirm(null)
    setStatus(t('sala.messageDeleted'))
  }

  const empty = !loading && !loadError && messages.length === 0

  return (
    <>
      <div
        ref={logRef}
        role="log"
        aria-live="off"
        aria-label={otherUsername !== null ? t('logLabel', { username: otherUsername }) : t('logLabelFallback')}
        aria-busy={loading || undefined}
        tabIndex={0}
        data-sala-chat-log=""
        onScroll={(event) => {
          const el = event.currentTarget
          if (unseen && el.scrollHeight - el.scrollTop - el.clientHeight < 120) onSeen?.()
        }}
        className="flex flex-1 flex-col gap-4 overflow-y-auto px-4 py-4 outline-none sala-focused:sala-focus"
      >
        {!loading && hasMore ? (
          <div className="flex flex-col items-center gap-2">
            <SalaButton variant="secondary" loading={loadingOlder} loadingLabel={tc('loading')} onClick={onLoadOlder}>
              {t('loadOlder')}
            </SalaButton>
            {/* Dentro del log: al aparecer, el log lo anuncia. */}
            {olderError ? <p className="sala-type-small text-sala-danger">{t('sala.olderError')}</p> : null}
          </div>
        ) : null}

        {empty ? (
          <p data-sala-chat-empty="" className="m-auto max-w-prose text-center sala-type-text text-sala-ink-secondary">
            {otherUsername ? t('sala.emptyConversation', { username: otherUsername }) : t('sala.emptyConversationLeft')}
          </p>
        ) : null}

        {groups.map((group) => {
          const headingId = `${uid}-${group.key}`
          return (
            <section key={group.key} aria-labelledby={headingId} data-sala-chat-day={group.key} className="flex flex-col gap-3">
              <h2 id={headingId} className="self-center sala-type-small text-sala-ink-secondary">
                {group.relative === 'today'
                  ? t('sala.today')
                  : group.relative === 'yesterday'
                    ? t('sala.yesterday')
                    : group.date}
              </h2>
              <ol role="list" className="flex flex-col gap-3">
                {group.messages.map((msg) => {
                  const mine = msg.sender_id === currentUserId
                  const orphaned = msg.sender_id === null
                  const temp = isTempMessage(msg)
                  const time = timeLabel(msg.created_at, locale)
                  const author = msg.users?.username ?? null
                  const state = temp && mine ? pending[msg.id] : undefined
                  return (
                    <li
                      key={msg.id}
                      data-sala-message={msg.id}
                      data-mine={mine ? '' : undefined}
                      tabIndex={-1}
                      className={cn(
                        'flex max-w-[85%] flex-col gap-1 outline-none sala-focused:sala-focus sm:max-w-[75%]',
                        mine ? 'items-end self-end' : 'items-start self-start'
                      )}
                    >
                      {mine ? (
                        <span className="sr-only">{t('you')}</span>
                      ) : (
                        <span className="px-1 sala-type-small font-semibold [overflow-wrap:anywhere]">
                          {orphaned ? t('deletedUser') : author ? `@${author}` : null}
                        </span>
                      )}
                      <p
                        className={cn(
                          'whitespace-pre-wrap px-4 py-2 sala-type-text [overflow-wrap:anywhere]',
                          state === 'failed'
                            ? 'border-2 border-dashed border-sala-danger text-sala-ink'
                            : mine
                              ? 'bg-sala-ink text-sala-background'
                              : 'bg-sala-panel text-sala-ink'
                        )}
                      >
                        {orphaned ? <span className="italic">{t('deletedMessage')}</span> : msg.content}
                      </p>
                      <div className={cn('flex flex-wrap items-center gap-2', mine ? 'flex-row-reverse' : 'flex-row')}>
                        <time dateTime={msg.created_at} className="px-1 sala-type-small text-sala-ink-secondary">
                          {time}
                        </time>
                        {state === 'sending' ? (
                          <span className="px-1 sala-type-small text-sala-ink-secondary" data-sala-send-state="sending">
                            {t('sala.sending')}
                          </span>
                        ) : null}
                        {orphaned || temp ? null : mine ? (
                          <SalaButton
                            variant="quiet"
                            icon={<TrashIcon />}
                            aria-label={t('sala.deleteMine', { time })}
                            aria-haspopup="dialog"
                            onClick={() => {
                              setDeleteError(null)
                              afterDeleteRef.current = null
                              setConfirm(msg)
                            }}
                            className="min-h-11 px-3"
                          >
                            {tm('delete')}
                          </SalaButton>
                        ) : (
                          <ReportButton
                            targetType="message"
                            targetId={msg.id}
                            contextLabel={t('sala.reportContext', { username: author ?? '', time })}
                            skin="sala"
                            closeLabel={tc('close')}
                            triggerClassName="min-h-11 px-3"
                          />
                        )}
                      </div>
                      {/* En su propia fila y en el orden en que se leen (no al revés como la de arriba). */}
                      {state === 'failed' ? (
                        <div className="flex flex-wrap items-center justify-end gap-x-2" data-sala-send-failed="">
                          <span className="px-1 sala-type-small font-semibold text-sala-danger" data-sala-send-state="failed">
                            {t('sala.notSent')}
                          </span>
                          <SalaButton
                            variant="quiet"
                            aria-label={t('sala.retryMine', { time })}
                            onClick={() => retry(msg.id)}
                            className="min-h-11 px-3"
                          >
                            {t('retry')}
                          </SalaButton>
                          <SalaButton
                            variant="quiet"
                            aria-label={t('sala.discardMine', { time })}
                            onClick={() => discard(msg.id)}
                            className="min-h-11 px-3"
                          >
                            {t('sala.discard')}
                          </SalaButton>
                        </div>
                      ) : null}
                    </li>
                  )
                })}
              </ol>
            </section>
          )
        })}
        <div ref={bottomRef} />
      </div>

      {unseen ? (
        <div className="flex justify-center px-4 py-2" data-sala-chat-unseen="">
          <SalaButton variant="secondary" onClick={showUnseen}>
            {t('sala.newMessages', { count: unseen.count })}
          </SalaButton>
        </div>
      ) : null}

      {/* Lo que pasa fuera del log (anteriores, borrado, lo que llega), en una región propia. */}
      <p role="status" className="sr-only" data-sala-chat-messages-live="">
        {status}
      </p>

      <SalaConfirmDialog
        open={confirm !== null}
        title={t('sala.deleteTitle')}
        message={tm('deleteMessageConfirmBody')}
        confirmLabel={tm('delete')}
        cancelLabel={tm('cancel')}
        danger
        loading={deleting}
        loadingLabel={t('sala.deleting')}
        error={deleteError}
        finalFocusRef={afterDeleteRef}
        onConfirm={() => void confirmDelete()}
        onCancel={() => {
          if (deleting) return
          setConfirm(null)
          setDeleteError(null)
        }}
      />
    </>
  )
}
