// ============================================================
// KULTURA — Los mensajes en «Sala» (fase 8.5 C4): por día con `h2` (C9), cada
// uno un `li` con quién lo escribe y `<time>` (C8), acciones con nombre propio
// ([Q4], C10), borrar con confirmación y el foco al siguiente o al campo,
// «Ver anteriores» con anuncio y foco (C6) y el vacío (C20). El reloj es fijo
// (solo `Date`): los rótulos no dependen de la hora a la que corra.
// ============================================================

import { createRef, useState, type RefObject } from 'react'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import type { Message } from '@/app/[locale]/(app)/chat/[id]/_components/conversation'

const actions = vi.hoisted(() => ({ deleteMessage: vi.fn() }))

vi.mock('next-intl', () => ({
  useTranslations: (ns?: string) => (key: string, v?: Record<string, unknown>) =>
    `${ns}.${key}${v ? `(${Object.values(v).join('|')})` : ''}`,
  useLocale: () => 'es',
}))
vi.mock('@/lib/social/actions', () => actions)
vi.mock('@/components/social/ReportButton', () => ({
  ReportButton: (props: { contextLabel: string; skin?: string; targetId: string }) => (
    <button type="button" data-skin={props.skin} aria-label={`report: ${props.contextLabel}`}>
      report
    </button>
  ),
}))

import { SalaMessageList, type SalaMessageListProps } from '@/components/chat/sala/SalaMessageList'

const ME = 'u1'
const local = (d: number, h: number, m = 0) => new Date(2026, 11, d, h, m).toISOString()

function msg(id: string, over: Partial<Message> = {}): Message {
  return {
    id,
    content: `texto ${id}`,
    sender_id: 'u2',
    created_at: local(2, 10),
    users: { username: 'lucia_lee', avatar_color: 'purple', avatar_initials: 'LL' },
    ...over,
  }
}

const MESSAGES = [
  msg('a', { created_at: local(1, 20, 3) }),
  msg('b', { sender_id: ME, created_at: local(1, 20, 4), users: { username: 'yo', avatar_color: 'blue', avatar_initials: 'YO' } }),
  msg('c', { created_at: local(2, 9, 0) }),
  msg('d', { sender_id: ME, created_at: local(2, 9, 5), users: null }),
]

function renderList(props: Partial<SalaMessageListProps> = {}) {
  const composerRef = createRef<HTMLDivElement>()
  const all: SalaMessageListProps = {
    conversationId: 'c1',
    currentUserId: ME,
    otherUsername: 'lucia_lee',
    messages: MESSAGES,
    loading: false,
    loadError: false,
    hasMore: false,
    loadingOlder: false,
    olderError: false,
    older: null,
    onLoadOlder: vi.fn(),
    onDeleted: vi.fn(),
    composerRef,
    logRef: createRef<HTMLDivElement>(),
    bottomRef: createRef<HTMLDivElement>(),
    ...props,
  }
  const view = render(
    <>
      <SalaMessageList {...all} />
      <div ref={composerRef}>
        <input aria-label="campo" />
      </div>
    </>
  )
  return { ...view, props: all }
}

/** Con estado, como en la página: lo borrado desaparece (y el botón que abrió el diálogo con él). */
function Stateful({ onDeleted }: { onDeleted: (id: string) => void }) {
  const [messages, setMessages] = useState(MESSAGES)
  const composerRef = createRef<HTMLDivElement>()
  return (
    <>
      <SalaMessageList
        conversationId="c1"
        currentUserId={ME}
        otherUsername="lucia_lee"
        messages={messages}
        loading={false}
        loadError={false}
        hasMore={false}
        loadingOlder={false}
        olderError={false}
        older={null}
        onLoadOlder={() => {}}
        onDeleted={(id) => {
          onDeleted(id)
          setMessages((prev) => prev.filter((m) => m.id !== id))
        }}
        composerRef={composerRef}
        logRef={createRef<HTMLDivElement>()}
        bottomRef={createRef<HTMLDivElement>()}
      />
      <div ref={composerRef}>
        <input aria-label="campo" />
      </div>
    </>
  )
}

const items = () => Array.from(document.querySelectorAll<HTMLElement>('[data-sala-message]'))
const live = () => document.querySelector('[data-sala-chat-messages-live]') as HTMLElement

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 11, 2, 12, 0))
  actions.deleteMessage.mockReset()
})
afterEach(() => {
  vi.useRealTimers()
})

describe('SalaMessageList (C4)', () => {
  it('un log con nombre; por día un `h2` («Ayer», «Hoy») y un `ol` de mensajes', () => {
    renderList()
    const log = screen.getByRole('log', { name: 'chat.logLabel(lucia_lee)' })
    // Fase 8.5 C6: el log no habla solo; los avisos van a la región de estado.
    expect(log.getAttribute('aria-live')).toBe('off')
    expect(within(log).getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual([
      'chat.sala.yesterday',
      'chat.sala.today',
    ])
    const lists = within(log).getAllByRole('list')
    expect(lists.map((l) => within(l).getAllByRole('listitem').length)).toEqual([2, 2])
    expect(lists[0].closest('section')?.getAttribute('aria-labelledby')).toBe(
      within(log).getAllByRole('heading')[0].id
    )
  })

  it('los del otro dicen «@nombre» a la vista; los tuyos, «Tú» para el lector; la hora en `<time>`', () => {
    renderList()
    const [a, b] = items()
    expect(a.textContent).toContain('@lucia_lee')
    expect(within(b).getByText('chat.you').className).toContain('sr-only')
    expect(b.hasAttribute('data-mine')).toBe(true)
    const time = a.querySelector('time') as HTMLTimeElement
    expect(time.getAttribute('datetime')).toBe(MESSAGES[0].created_at)
    expect(time.textContent).toBe('20:03')
  })

  it('acciones con nombre propio: borrar el tuyo, denunciar el suyo ([Q4] a)', () => {
    renderList()
    const [a, b] = items()
    expect(within(b).getByRole('button', { name: 'chat.sala.deleteMine(20:04)' }).textContent).toContain('moderation.delete')
    expect(within(a).getByRole('button', { name: 'report: chat.sala.reportContext(lucia_lee|20:03)' }).getAttribute('data-skin')).toBe('sala')
    expect(within(a).queryByRole('button', { name: /deleteMine/ })).toBeNull()
  })

  it('el de una cuenta borrada y los que se están enviando, sin acciones', () => {
    renderList({
      messages: [msg('x', { sender_id: null, users: null, content: '' }), msg('temp-1', { sender_id: ME })],
    })
    const [x, temp] = items()
    expect(x.textContent).toContain('chat.deletedUser')
    expect(x.textContent).toContain('chat.deletedMessage')
    expect(within(x).queryByRole('button')).toBeNull()
    expect(within(temp).queryByRole('button')).toBeNull()
  })

  it('borrar pregunta; al confirmar borra, lo anuncia y el foco va al mensaje siguiente', async () => {
    actions.deleteMessage.mockResolvedValue(undefined)
    const onDeleted = vi.fn()
    render(<Stateful onDeleted={onDeleted} />)
    const button = within(items()[1]).getByRole('button', { name: 'chat.sala.deleteMine(20:04)' })
    button.focus()
    fireEvent.click(button)
    const dialog = await screen.findByRole('alertdialog', { name: 'chat.sala.deleteTitle' })
    fireEvent.click(within(dialog).getByRole('button', { name: 'moderation.delete' }))
    await waitFor(() => expect(onDeleted).toHaveBeenCalledWith('b'))
    expect(actions.deleteMessage).toHaveBeenCalledWith('c1', 'b')
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
    expect(live().textContent).toBe('chat.sala.messageDeleted')
    await waitFor(() => expect(document.activeElement?.getAttribute('data-sala-message')).toBe('c'))
  })

  it('si era el último, el foco va al campo de escribir', async () => {
    actions.deleteMessage.mockResolvedValue(undefined)
    render(<Stateful onDeleted={() => {}} />)
    const last = items()[3]
    const button = within(last).getByRole('button', { name: 'chat.sala.deleteMine(09:05)' })
    button.focus()
    fireEvent.click(button)
    const dialog = await screen.findByRole('alertdialog')
    fireEvent.click(within(dialog).getByRole('button', { name: 'moderation.delete' }))
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('textbox', { name: 'campo' })))
  })

  it('si borrar falla, el error se queda en el diálogo', async () => {
    actions.deleteMessage.mockRejectedValue(new Error('red'))
    const onDeleted = vi.fn()
    renderList({ onDeleted })
    fireEvent.click(within(items()[1]).getByRole('button', { name: /deleteMine/ }))
    const dialog = await screen.findByRole('alertdialog')
    fireEvent.click(within(dialog).getByRole('button', { name: 'moderation.delete' }))
    await waitFor(() => expect(within(dialog).getByText('moderation.deleteMessageError')).toBeTruthy())
    expect(onDeleted).not.toHaveBeenCalled()
  })

  it('«Ver mensajes anteriores»: al llegar, dice cuántos y el foco va al primero (C6)', () => {
    const onLoadOlder = vi.fn()
    const { rerender, props } = renderList({ hasMore: true, onLoadOlder })
    fireEvent.click(screen.getByRole('button', { name: 'chat.loadOlder' }))
    expect(onLoadOlder).toHaveBeenCalledTimes(1)
    rerender(
      <>
        <SalaMessageList {...props} hasMore={false} older={{ count: 2, firstId: 'a' }} />
        <div ref={props.composerRef as RefObject<HTMLDivElement | null>}>
          <input aria-label="campo" />
        </div>
      </>
    )
    expect(live().textContent).toBe('chat.sala.olderLoaded(2)')
    expect(document.activeElement).toBe(items()[0])
    expect(screen.queryByRole('button', { name: 'chat.loadOlder' })).toBeNull()
  })

  it('si fallan los anteriores, lo dice junto al botón', () => {
    renderList({ hasMore: true, olderError: true })
    expect(within(screen.getByRole('log')).getByText('chat.sala.olderError')).toBeTruthy()
  })

  it('vacío: «Aún no os habéis escrito. Saluda a @x.» (C20); sin el otro, otro texto', () => {
    const { unmount } = renderList({ messages: [] })
    expect(screen.getByText('chat.sala.emptyConversation(lucia_lee)')).toBeTruthy()
    unmount()
    renderList({ messages: [], otherUsername: null })
    expect(screen.getByRole('log', { name: 'chat.logLabelFallback' })).toBeTruthy()
    expect(screen.getByText('chat.sala.emptyConversationLeft')).toBeTruthy()
  })

  it('cargando: ni vacío ni botón de anteriores', () => {
    renderList({ messages: [], loading: true, hasMore: true })
    expect(screen.queryByText(/emptyConversation/)).toBeNull()
    expect(screen.queryByRole('button', { name: 'chat.loadOlder' })).toBeNull()
  })

  it('lo que se envía dice «Enviando…»; lo que no se envió, «No se ha enviado» con Reintentar y Descartar con nombre propio (C5)', () => {
    const onRetry = vi.fn()
    renderList({
      messages: [
        msg('temp-1', { sender_id: ME, created_at: local(2, 11, 0) }),
        msg('temp-2', { sender_id: ME, created_at: local(2, 11, 5) }),
      ],
      pending: { 'temp-1': 'sending', 'temp-2': 'failed' },
      onRetry,
    })
    const [sending, failed] = items()
    expect(within(sending).getByText('chat.sala.sending')).toBeTruthy()
    expect(within(sending).queryByRole('button')).toBeNull()
    expect(within(failed).getByText('chat.sala.notSent')).toBeTruthy()
    const retry = within(failed).getByRole('button', { name: 'chat.sala.retryMine(11:05)' })
    expect(retry.textContent).toContain('chat.retry')
    expect(within(failed).getByRole('button', { name: 'chat.sala.discardMine(11:05)' }).textContent).toContain('chat.sala.discard')
    fireEvent.click(retry)
    expect(onRetry).toHaveBeenCalledWith('temp-2')
    expect(document.activeElement).toBe(screen.getByRole('textbox', { name: 'campo' }))
  })

  it('Descartar: el foco va al mensaje siguiente o, si no hay, al campo', () => {
    const onDiscard = vi.fn()
    renderList({
      messages: [msg('temp-1', { sender_id: ME, created_at: local(2, 11, 0) }), msg('e', { created_at: local(2, 11, 3) })],
      pending: { 'temp-1': 'failed' },
      onDiscard,
    })
    fireEvent.click(within(items()[0]).getByRole('button', { name: /discardMine/ }))
    expect(onDiscard).toHaveBeenCalledWith('temp-1')
    expect(document.activeElement).toBe(items()[1])
  })

  it('«N mensajes nuevos» ([Q6]): lleva el foco al primero y se va', () => {
    const onSeen = vi.fn()
    renderList({ unseen: { count: 2, firstId: 'c' }, onSeen })
    fireEvent.click(screen.getByRole('button', { name: 'chat.sala.newMessages(2)' }))
    expect(document.activeElement).toBe(items()[2])
    expect(onSeen).toHaveBeenCalledTimes(1)
  })

  it('los avisos de fuera (C6) van a la región de estado', () => {
    const { rerender, props } = renderList({ notice: { text: 'hola', seq: 1 } })
    expect(live().textContent).toBe('hola')
    rerender(
      <>
        <SalaMessageList {...props} notice={{ text: 'otra', seq: 2 }} />
        <div ref={props.composerRef as RefObject<HTMLDivElement | null>}>
          <input aria-label="campo" />
        </div>
      </>
    )
    expect(live().textContent).toBe('otra')
  })
})
