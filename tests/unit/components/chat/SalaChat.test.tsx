// ============================================================
// KULTURA — Mensajes en «Sala» (fase 8.5 C1): `h1`, la lista con nombre y,
// por fila, el «@nombre» como único enlace, la fecha en `<time>`, el último
// mensaje («Tú: …») y «Sin leer» en texto (C15, C16); el vacío, el error con
// «Reintentar» y «Nueva conversación» (C2: «Ver conversación» si ya existe,
// «Escribir» si no, error en la fila, foco, buscador desde 8 amigos; sin
// amigos y error de amigos, C21).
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

describe('SalaChat (C1–C2): «Nueva conversación»', () => {
  async function openDialog() {
    const opener = screen.getByRole('button', { name: 'chat.startChat' })
    opener.focus()
    fireEvent.click(opener)
    return screen.findByRole('dialog', { name: 'chat.sala.newTitle' })
  }

  /** Las regiones del diálogo de amigos (`SalaDialog` tiene las suyas). */
  const live = (dialog: HTMLElement, role: 'alert' | 'status') =>
    dialog.querySelector(`[data-sala-chat-live][role="${role}"]`) as HTMLElement

  const many = (n: number): SalaChatFriend[] =>
    Array.from({ length: n }, (_, i) => ({
      id: `f${i}`,
      username: ['lucía_lee', 'marta_amiga', 'bruno', 'ana', 'pablo', 'irene', 'jorge', 'sara', 'luis'][i] ?? `amigo_${i}`,
      avatarColor: 'blue',
      avatarInitials: 'AM',
    }))

  it('con quien ya hay conversación, «Ver conversación» la abre (no crea otra); con los demás, «Escribir»', async () => {
    renderChat()
    const dialog = await openDialog()
    const items = within(within(dialog).getByRole('list', { name: 'chat.sala.newTitle' })).getAllByRole('listitem')
    expect(items).toHaveLength(2)
    const view = within(items[0]).getByRole('link', { name: 'chat.sala.viewWith(lucia_lee)' })
    expect(view.getAttribute('href')).toBe('/chat/c1')
    expect(view.textContent).toBe('chat.sala.view')
    expect(within(items[0]).queryByRole('button', { name: /writeTo/ })).toBeNull()
    expect(within(items[1]).getByRole('button', { name: 'chat.sala.writeTo(marta_amiga)' })).toBeTruthy()
  })

  it('el foco entra en el diálogo (primer amigo) y, al cerrar, vuelve a «Nueva conversación»', async () => {
    renderChat()
    const dialog = await openDialog()
    await waitFor(() => expect(document.activeElement).toBe(within(dialog).getByRole('link', { name: 'chat.sala.viewWith(lucia_lee)' })))
    fireEvent.keyDown(document.activeElement as Element, { key: 'Escape' })
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('button', { name: 'chat.startChat' })))
  })

  it('«Escribir» abre la conversación y navega a ella', async () => {
    client.openConversation.mockResolvedValue({ conversationId: 'c9' })
    renderChat()
    const dialog = await openDialog()
    fireEvent.click(within(dialog).getByRole('button', { name: 'chat.sala.writeTo(marta_amiga)' }))
    await waitFor(() => expect(router.push).toHaveBeenCalledWith('/chat/c9'))
    expect(client.openConversation).toHaveBeenCalledWith('u6')
  })

  it('si el otro salió, la conversación no cuenta: «Escribir» (la reabre)', async () => {
    renderChat({ conversations: [conv('c3', { otherUser: null })] })
    const dialog = await openDialog()
    expect(within(dialog).queryByRole('link', { name: /viewWith/ })).toBeNull()
    expect(within(dialog).getAllByRole('button', { name: /^chat\.sala\.writeTo/ })).toHaveLength(2)
  })

  it('si falla abrir, el error queda en su fila, unido al botón, y se anuncia; el foco no se mueve y se reintenta', async () => {
    client.openConversation.mockRejectedValueOnce(new Error('red')).mockResolvedValueOnce({ conversationId: 'c9' })
    renderChat({ conversations: [] })
    const dialog = await openDialog()
    const marta = within(dialog).getByRole('button', { name: 'chat.sala.writeTo(marta_amiga)' })
    marta.focus()
    fireEvent.click(marta)
    const text = 'chat.sala.openError(marta_amiga)'
    await waitFor(() => expect(live(dialog, 'alert').textContent).toBe(text))
    const describedBy = marta.getAttribute('aria-describedby')
    expect(describedBy).toBeTruthy()
    const error = document.getElementById(describedBy as string) as HTMLElement
    expect(error.textContent).toBe(text)
    expect(marta.closest('li')?.contains(error)).toBe(true)
    // Solo en su fila; la de Lucía, sin error.
    const lucia = within(dialog).getByRole('button', { name: 'chat.sala.writeTo(lucia_lee)' })
    expect(lucia.getAttribute('aria-describedby')).toBeNull()
    expect(document.activeElement).toBe(marta)
    expect((marta as HTMLButtonElement).disabled).toBe(false)
    expect(router.push).not.toHaveBeenCalled()
    fireEvent.click(marta)
    await waitFor(() => expect(router.push).toHaveBeenCalledWith('/chat/c9'))
  })

  it('si ya no sois amigos, la fila lo dice (C14)', async () => {
    client.openConversation.mockRejectedValueOnce(new ApiError('forbidden', 403, { message: CHAT_ERRORS.notFriends }))
    renderChat({ conversations: [] })
    const dialog = await openDialog()
    fireEvent.click(within(dialog).getByRole('button', { name: 'chat.sala.writeTo(lucia_lee)' }))
    await waitFor(() =>
      expect(live(dialog, 'alert').textContent).toBe('chat.sala.notFriendsRow(lucia_lee)')
    )
  })

  it('con menos de 8 amigos no hay buscador', async () => {
    renderChat({ friends: many(7) })
    const dialog = await openDialog()
    expect(within(dialog).queryByRole('searchbox')).toBeNull()
  })

  it('desde 8 amigos: buscador con etiqueta y foco; filtra sin mayúsculas ni tildes y anuncia cuántos quedan', async () => {
    renderChat({ friends: many(9), conversations: [] })
    const dialog = await openDialog()
    const search = within(dialog).getByRole('searchbox', { name: 'chat.sala.searchFriends' })
    await waitFor(() => expect(document.activeElement).toBe(search))
    const status = live(dialog, 'status')
    expect(status.textContent).toBe('')
    fireEvent.change(search, { target: { value: '@LUCIA' } })
    const list = within(dialog).getByRole('list', { name: 'chat.sala.newTitle' })
    expect(within(list).getAllByRole('listitem')).toHaveLength(1)
    expect(within(list).getByRole('button', { name: 'chat.sala.writeTo(lucía_lee)' })).toBeTruthy()
    expect(status.textContent).toBe('chat.sala.searchResults(1)')
    fireEvent.change(search, { target: { value: 'ar' } })
    expect(within(within(dialog).getByRole('list')).getAllByRole('listitem')).toHaveLength(2)
    expect(status.textContent).toBe('chat.sala.searchResults(2)')
  })

  it('sin resultados lo dice (y lo anuncia); al borrar vuelven todos', async () => {
    renderChat({ friends: many(9), conversations: [] })
    const dialog = await openDialog()
    const search = within(dialog).getByRole('searchbox', { name: 'chat.sala.searchFriends' })
    fireEvent.change(search, { target: { value: 'zzz' } })
    expect(within(dialog).queryByRole('list')).toBeNull()
    expect(within(dialog).getAllByText('chat.sala.noMatches(zzz)')).toHaveLength(2)
    fireEvent.change(search, { target: { value: '' } })
    expect(within(within(dialog).getByRole('list')).getAllByRole('listitem')).toHaveLength(9)
    expect(live(dialog, 'status').textContent).toBe('')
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
