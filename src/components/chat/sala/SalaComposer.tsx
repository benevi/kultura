'use client'

// ============================================================
// KULTURA — El campo de escribir en «Sala» (fase 8.5 C5, [Q5], [Q8], C17)
//
// - Varias líneas: un `<textarea>` con el aspecto de los campos de «Sala»
//   (`SALA_CONTROL`) que crece con el texto hasta 5 líneas y después se
//   desplaza por dentro. No es `SalaTextarea`: allí la etiqueta va siempre a la
//   vista y aquí ([Q5]) es solo para el lector («Mensaje para @x»); el
//   *placeholder* dice lo mismo y el campo siempre está en el mismo sitio.
// - Enter envía y Mayús+Enter salta de línea en escritorio; con pantalla
//   táctil (puntero grueso) Enter salta de línea y se envía con el botón. Nunca
//   mientras se compone texto con un método de entrada (IME).
// - Contador a la vista desde 1800 de 2000 caracteres, unido al campo con
//   `aria-describedby`; al llegar al tope se anuncia una vez.
// - Si ya no se puede escribir, en su sitio un aviso con la causa ([Q8]): el
//   otro salió, o ya no sois amigos (bloquear también acaba la amistad, así
//   que no se desvela un bloqueo).
// ============================================================

import { useId, useLayoutEffect, useRef, useSyncExternalStore, type KeyboardEvent, type RefObject } from 'react'
import { useTranslations } from 'next-intl'
import { cn } from '@/lib/utils/index'
import { SalaButton } from '@/components/sala/SalaButton'
import { SalaNotice } from '@/components/sala/SalaNotice'
import { SALA_CONTROL, SALA_CONTROL_STATE } from '@/components/sala/SalaField'

export const MESSAGE_MAX = 2000
/** Desde aquí se ve el contador. */
export const COUNTER_FROM = 1800
const MAX_LINES = 5

const COARSE = '(pointer: coarse)'

function subscribeCoarse(onChange: () => void) {
  const query = window.matchMedia(COARSE)
  query.addEventListener('change', onChange)
  return () => query.removeEventListener('change', onChange)
}

/** Pantalla táctil: Enter salta de línea. En el servidor, escritorio. */
function useCoarsePointer(): boolean {
  return useSyncExternalStore(
    subscribeCoarse,
    () => window.matchMedia(COARSE).matches,
    () => false
  )
}

function SendIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} aria-hidden="true">
      <path d="M22 2 11 13M22 2 15 22l-4-9-9-4 20-7z" />
    </svg>
  )
}

export interface SalaComposerProps {
  canSend: boolean
  /** El otro; `null` si salió. */
  otherUsername: string | null
  text: string
  onTextChange: (text: string) => void
  /** Envía el borrador; `false` si no había nada. */
  onSend: () => boolean
  textareaRef?: RefObject<HTMLTextAreaElement | null>
}

export function SalaComposer({ canSend, otherUsername, text, onTextChange, onSend, textareaRef }: SalaComposerProps) {
  const t = useTranslations('chat')
  const id = useId()
  const ownRef = useRef<HTMLTextAreaElement>(null)
  const ref = textareaRef ?? ownRef
  const coarse = useCoarsePointer()

  // Crece con el texto hasta 5 líneas.
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const style = window.getComputedStyle(el)
    const line = parseFloat(style.lineHeight) || 24
    const chrome =
      parseFloat(style.paddingTop) + parseFloat(style.paddingBottom) + parseFloat(style.borderTopWidth) + parseFloat(style.borderBottomWidth)
    const max = line * MAX_LINES + chrome
    el.style.height = 'auto'
    const wanted = el.scrollHeight + parseFloat(style.borderTopWidth) + parseFloat(style.borderBottomWidth)
    el.style.height = `${Math.min(wanted, max)}px`
    el.style.overflowY = wanted > max ? 'auto' : 'hidden'
  }, [text, ref, canSend])

  if (!canSend) {
    return (
      <div className="border-t-2 border-sala-border px-4 py-3" data-sala-chat-cannot-write="">
        <SalaNotice tone="info" live="polite">
          {otherUsername === null ? t('sala.cannotWriteLeft') : t('sala.cannotWrite')}
        </SalaNotice>
      </div>
    )
  }

  const length = text.length
  const full = length >= MESSAGE_MAX
  const label = otherUsername ? t('sala.messageFor', { username: otherUsername }) : t('messageLabel')

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key !== 'Enter' || event.shiftKey || event.altKey || event.ctrlKey || event.metaKey) return
    if (event.nativeEvent.isComposing || coarse) return
    event.preventDefault()
    onSend()
  }

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        onSend()
        ref.current?.focus()
      }}
      className="flex items-end gap-2 border-t-2 border-sala-border px-4 py-3"
      data-sala-chat-composer=""
    >
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <label htmlFor={`${id}-text`} className="sr-only">
          {label}
        </label>
        <textarea
          ref={ref}
          id={`${id}-text`}
          rows={1}
          value={text}
          onChange={(event) => onTextChange(event.target.value)}
          onKeyDown={onKeyDown}
          placeholder={label}
          maxLength={MESSAGE_MAX}
          enterKeyHint={coarse ? 'enter' : 'send'}
          aria-describedby={length >= COUNTER_FROM ? `${id}-count` : undefined}
          className={cn(SALA_CONTROL, SALA_CONTROL_STATE.rest, 'resize-none overflow-hidden')}
        />
        {length >= COUNTER_FROM ? (
          <p
            id={`${id}-count`}
            data-sala-chat-counter=""
            className={cn('self-end sala-type-small', full ? 'font-semibold text-sala-ink' : 'text-sala-ink-secondary')}
          >
            {t('sala.counter', { count: length, max: MESSAGE_MAX })}
          </p>
        ) : null}
        {/* Solo al llegar al tope: no se anuncia cada tecla. */}
        <p role="status" className="sr-only" data-sala-chat-counter-live="">
          {full ? t('sala.maxReached', { max: MESSAGE_MAX }) : ''}
        </p>
      </div>
      <SalaButton type="submit" icon={<SendIcon />} label={t('send')} disabled={!text.trim()} className="shrink-0" />
    </form>
  )
}
