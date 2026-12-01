// ============================================================
// KULTURA — Mensajes en «Sala» (fase 8.5 C1): `h1`, la lista con nombre y,
// por fila, el «@nombre» como único enlace, la fecha en `<time>`, el último
// mensaje («Tú: …») y «Sin leer» en texto (C15, C16); el vacío, el error con
// «Reintentar» y «Nueva conversación» (amigos, sin amigos, error de amigos
// y error al abrir, C21).
// ============================================================

import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import type { ConversationSummary } from '@/lib/chat/service'
import type { SalaChatFriend } from '@/components/chat/sala/SalaChat'

const client = vi.hoisted(() => ({ openConversation: vi.fn() }))
const router = vi.hoisted(() => ({ refresh: vi.fn(), push: vi.fn() }))

vi.mock('@/i18n/navigation', async () => {
  const React = await import('react')
  return {
    Link: React.forwardRef<HTMLAnchorElement, React.AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }>(
      function Link({ href, children, ...rest }, ref) {
        return (
          <a ref={ref} href={href} {...rest}>
            {children}
          </a>
        )
      }
    ),
    useRouter: () => router,
  }
})
vi.mock('next-intl', () => ({
  useTranslations: (ns?: string) => (key: string, v?: Record<string, unknown>) =>
    `${ns}.${key}${v ? `(${Object.values(v).join('|')})` : ''}`,
  useLocale: () => 'es',
}))
vi.mock('@/lib/chat/client', () => client)
vi.mock('@/lib/logger', () => ({ createLogger: () => ({ error: vi.fn(), warn: vi.fn(), info: vi.fn() }) }))

import { ApiError } from '@/lib/api/client'
import { SalaChat, conversationDate } from '@/components/chat/sala/SalaChat'
import { CHAT_ERRORS } from '@/lib/chat/errors'

const HOUR = 3600_000
const ago = (h: number) => new Date(Date.now() - h * HOUR).toISOString()

function conv(id: string, over: Partial<ConversationSummary> = {}): ConversationSummary {
  return {
    id,
    lastMessageAt: ago(1),
    otherUser: { id: `u-${id}`, username: `user_${id}`, avatar_color: 'blue', avatar_initials: 'US' },
    lastMessage: { content: `Hola desde ${id}`, isMine: false },
    unread: false,
    ...over,
  }
}

const CONVERSATIONS = [
  conv('c1', { unread: true, otherUser: { id: 'u2', username: 'lucia_lee', avatar_color: 'purple', avatar_initials: 'LL' } }),
  conv('c2', { lastMessage: { content: 'Te la paso esta noche', isMine: true } }),
  conv('c3', { otherUser: null }),
  conv('c4', { lastMessage: null }),
]
const FRIENDS: SalaChatFriend[] = [
  { id: 'u2', username: 'lucia_lee', avatarColor: 'purple', avatarInitials: 'LL' },
  { id: 'u6', username: 'marta_amiga', avatarColor: 'red', avatarInitials: 'MA' },
]

function renderChat(props: Partial<React.ComponentProps<typeof SalaChat>> = {}) {
  return render(<SalaChat conversations={CONVERSATIONS} friends={FRIENDS} {...props} />)
}

const rows = () => within(screen.getByRole('list', { name: 'chat.sala.listTitle' })).getAllByRole('listitem')

beforeEach(() => {
  client.openConversation.mockReset()
  router.refresh.mockReset()
  router.push.mockReset()
})

describe('SalaChat (C1): la lista', () => {
  it('`h1` «Mensajes», «Nueva conversación» en la cabecera y una lista con nombre', () => {
    renderChat()
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('chat.title')
    expect(screen.getByRole('button', { name: 'chat.startChat' })).toBeTruthy()
    expect(rows()).toHaveLength(4)
  })

  it('cada fila tiene un único enlace, el «@nombre», a su conversación (C15)', () => {
    renderChat()
    const links = rows().map((row) => within(row).getAllByRole('link'))
    expect(links.map((l) => l.length)).toEqual([1, 1, 1, 1])
    expect(links.map(([a]) => [a.textContent, a.getAttribute('href')])).toEqual([
      ['@lucia_lee', '/chat/c1'],
      ['@user_c2', '/chat/c2'],
      ['chat.sala.otherLeft', '/chat/c3'],
      ['@user_c4', '/chat/c4'],
    ])
  })

  it('el último mensaje: el del otro tal cual, el tuyo con «Tú», y la vacía lo dice', () => {
    renderChat()
    const [c1, c2, , c4] = rows()
    expect(c1.textContent).toContain('Hola desde c1')
    expect(c2.textContent).toContain('chat.sala.mine(Te la paso esta noche)')
    expect(c4.textContent).toContain('chat.sala.noMessages')
  })

  it('«Sin leer» va en texto, solo en la que lo está (no solo color)', () => {
    renderChat()
    expect(rows().map((r) => r.textContent?.includes('chat.sala.unread'))).toEqual([true, false, false, false])
  })

  it('la fecha va en `<time>` con `datetime`', () => {
    renderChat()
    const time = rows()[0].querySelector('time')
    expect(time?.getAttribute('datetime')).toBe(CONVERSATIONS[0].lastMessageAt)
    expect(time?.textContent).toBe('hace 1 hora')
  })

  it('vacío: SalaBlockState con «Nueva conversación» dentro (y no en la cabecera)', () => {
    renderChat({ conversations: [] })
    expect(screen.queryByRole('list', { name: 'chat.sala.listTitle' })).toBeNull()
    expect(screen.getByRole('heading', { name: 'chat.sala.emptyTitle' })).toBeTruthy()
    expect(screen.getAllByRole('button', { name: 'chat.startChat' })).toHaveLength(1)
  })

  it('error al leer: lo dice y «Reintentar» vuelve a pedir la página (C13)', () => {
    renderChat({ conversations: null })
    expect(screen.getByText('chat.sala.loadError')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'errors.tryAgain' }))
    expect(router.refresh).toHaveBeenCalledTimes(1)
    // «Nueva conversación» sigue a mano.
    expect(screen.getByRole('button', { name: 'chat.startChat' })).toBeTruthy()
  })
})

describe('conversationDate', () => {
  const now = Date.parse('2026-12-02T12:00:00Z')
  it('minutos, horas, ayer, días y, desde una semana, la fecha', () => {
    expect(conversationDate('2026-12-02T11:57:00Z', 'es', now)).toBe('hace 3 minutos')
    expect(conversationDate('2026-12-02T09:00:00Z', 'es', now)).toBe('hace 3 horas')
    expect(conversationDate('2026-12-01T10:00:00Z', 'es', now)).toBe('ayer')
    expect(conversationDate('2026-11-28T12:00:00Z', 'es', now)).toBe('hace 4 días')
    expect(conversationDate('2026-11-12T12:00:00Z', 'es', now)).toBe('12 nov')
    expect(conversationDate('2025-11-12T12:00:00Z', 'es', now)).toBe('12 nov 2025')
    expect(conversationDate('2026-11-12T12:00:00Z', 'en', now)).toBe('Nov 12')
  })
})

describe('SalaChat (C1): «Nueva conversación»', () => {
  async function openDialog() {
    fireEvent.click(screen.getByRole('button', { name: 'chat.startChat' }))
    return screen.findByRole('dialog', { name: 'chat.sala.newTitle' })
  }

  it('los amigos, cada uno con «Escribir» que dice a quién; al pulsar abre y navega', async () => {
    client.openConversation.mockResolvedValue({ conversationId: 'c9' })
    renderChat()
    const dialog = await openDialog()
    const buttons = within(dialog).getAllByRole('button', { name: /^chat\.sala\.writeTo/ })
    expect(buttons.map((b) => b.getAttribute('aria-label'))).toEqual([
      'chat.sala.writeTo(lucia_lee)',
      'chat.sala.writeTo(marta_amiga)',
    ])
    fireEvent.click(buttons[1])
    await waitFor(() => expect(router.push).toHaveBeenCalledWith('/chat/c9'))
    expect(client.openConversation).toHaveBeenCalledWith('u6')
  })

  it('si falla abrir, el error se dice en el diálogo y se puede volver a intentar', async () => {
    client.openConversation.mockRejectedValueOnce(new ApiError('forbidden', 403, { message: CHAT_ERRORS.notFriends }))
    renderChat()
    const dialog = await openDialog()
    const [lucia] = within(dialog).getAllByRole('button', { name: /^chat\.sala\.writeTo/ })
    fireEvent.click(lucia)
    await waitFor(() => expect(within(dialog).getByRole('alert').textContent).toContain('chat.notFriendsError'))
    expect(router.push).not.toHaveBeenCalled()
    expect((lucia as HTMLButtonElement).disabled).toBe(false)
  })

  it('sin amigos: lo dice con «Ir a Amigos»', async () => {
    renderChat({ friends: [] })
    const dialog = await openDialog()
    expect(within(dialog).getByText('chat.sala.noFriends')).toBeTruthy()
    expect(within(dialog).getByRole('link', { name: 'chat.sala.goToFriends' }).getAttribute('href')).toBe('/friends')
  })

  it('si no se pudieron leer los amigos, lo dice ahí con «Reintentar» (C21)', async () => {
    renderChat({ friends: null })
    const dialog = await openDialog()
    expect(within(dialog).getByText('chat.sala.friendsError')).toBeTruthy()
    fireEvent.click(within(dialog).getByRole('button', { name: 'errors.tryAgain' }))
    expect(router.refresh).toHaveBeenCalledTimes(1)
  })
})
