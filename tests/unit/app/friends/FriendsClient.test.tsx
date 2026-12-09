// Fase 8.5 AM0b · Amigos de hoy: rechazar una solicitud no hace amigo, el
// foco no se pierde tras aceptar, rechazar o quitar, los errores se ven y se
// anuncian, y si no se pudieron leer las solicitudes se dice.
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

const actions = vi.hoisted(() => ({
  sendFriendRequest: vi.fn(),
  respondToFriendRequest: vi.fn(),
  removeFriend: vi.fn(),
  getBlockState: vi.fn(async () => ({ enabled: false, blocked: false })),
  getBlockedUsers: vi.fn(async () => ({ enabled: true, users: [] as unknown[] })),
  blockUser: vi.fn(),
  unblockUser: vi.fn(),
}))
const apiFetch = vi.hoisted(() => vi.fn())
const refresh = vi.hoisted(() => vi.fn())

vi.mock('next-intl', () => ({ useTranslations: () => (key: string) => key }))
vi.mock('@/i18n/navigation', () => ({
  Link: ({ href, children, className }: { href: string; children: React.ReactNode; className?: string }) => (
    <a href={href} className={className}>
      {children}
    </a>
  ),
  useRouter: () => ({ refresh }),
}))
vi.mock('@/lib/social/actions', () => actions)
vi.mock('@/lib/api/client', () => ({ apiFetch }))
vi.mock('@/components/push/PushOffer', () => ({ PushOffer: () => null }))

import { FriendsClient } from '@/app/[locale]/(app)/friends/FriendsClient'
import type { Friendship } from '@/types/user'

function friendship(id: string, username: string, status: 'pending' | 'accepted'): Friendship {
  return {
    id,
    requesterId: status === 'pending' ? `u-${username}` : 'me',
    receiverId: status === 'pending' ? 'me' : `u-${username}`,
    status,
    createdAt: '2026-10-01',
    otherUser: { id: `u-${username}`, username, avatarColor: 'blue', avatarInitials: 'XX', createdAt: '' },
  }
}

const friendsSection = () => screen.getByRole('heading', { name: 'myFriends' }).closest('section') as HTMLElement
const announced = (role: 'status' | 'alert', text: string) =>
  screen.getAllByRole(role).some((el) => el.textContent?.includes(text))

function renderClient(props: Partial<Parameters<typeof FriendsClient>[0]> = {}) {
  return render(
    <FriendsClient
      friends={[friendship('f1', 'lucia', 'accepted')]}
      pendingRequests={[friendship('p1', 'pau', 'pending'), friendship('p2', 'nora', 'pending')]}
      profileUrl="https://example.com/es/u/yo"
      {...props}
    />
  )
}

beforeEach(() => {
  Object.values(actions).forEach((fn) => fn.mockReset())
  actions.getBlockState.mockResolvedValue({ enabled: false, blocked: false })
  actions.getBlockedUsers.mockResolvedValue({ enabled: true, users: [] })
  apiFetch.mockReset()
  refresh.mockReset()
})
afterEach(() => vi.restoreAllMocks())

describe('FriendsClient (AM0b)', () => {
  it('el buscador de amigos tiene nombre accesible: el título de su sección', () => {
    renderClient()
    expect(screen.getByRole('textbox', { name: 'searchFriend' })).toBeTruthy()
  })

  it('rechazar quita la solicitud y NO pasa a la persona a «Mis amigos»', async () => {
    actions.respondToFriendRequest.mockResolvedValue(undefined)
    renderClient()
    fireEvent.click(screen.getAllByRole('button', { name: 'decline' })[0])
    await waitFor(() => expect(screen.queryByRole('link', { name: 'pau' })).toBeNull())
    expect(within(friendsSection()).queryByText('pau')).toBeNull()
    expect(actions.respondToFriendRequest).toHaveBeenCalledWith('p1', 'decline')
    expect(announced('status', 'requestDeclined')).toBe(true)
  })

  it('aceptar la pasa a «Mis amigos» y lo anuncia', async () => {
    actions.respondToFriendRequest.mockResolvedValue(undefined)
    renderClient()
    fireEvent.click(screen.getAllByRole('button', { name: 'accept' })[0])
    await waitFor(() => expect(within(friendsSection()).getByRole('link', { name: 'pau' })).toBeTruthy())
    expect(announced('status', 'nowFriends')).toBe(true)
  })

  it('tras resolver una solicitud, el foco va a la siguiente; con la última, a «Mis amigos»', async () => {
    actions.respondToFriendRequest.mockResolvedValue(undefined)
    renderClient()
    fireEvent.click(screen.getAllByRole('button', { name: 'decline' })[0])
    // La de nora ocupa el hueco: su primer botón («Aceptar») tiene el foco.
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('button', { name: 'accept' })))

    fireEvent.click(screen.getByRole('button', { name: 'decline' }))
    // Ya no hay solicitudes (la sección desaparece): el foco, al título de «Mis amigos».
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('heading', { name: 'myFriends' })))
  })

  it('al quitar a la última amiga, el foco va al título de «Mis amigos» y se anuncia', async () => {
    actions.removeFriend.mockResolvedValue(undefined)
    renderClient({ pendingRequests: [] })
    fireEvent.click(screen.getByRole('button', { name: 'unfriend' }))
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('heading', { name: 'myFriends' })))
    expect(announced('status', 'unfriended')).toBe(true)
  })

  it('si una acción falla, la fila se queda, el error se anuncia y el foco vuelve al botón', async () => {
    actions.respondToFriendRequest.mockRejectedValue(new Error('500'))
    renderClient()
    fireEvent.click(screen.getAllByRole('button', { name: 'accept' })[0])
    await waitFor(() => expect(announced('alert', 'acceptError')).toBe(true))
    expect(screen.getByRole('link', { name: 'pau' })).toBeTruthy()
    await waitFor(() => expect(document.activeElement).toBe(screen.getAllByRole('button', { name: 'accept' })[0]))
  })

  it('si falla pedir amistad desde la búsqueda, se dice', async () => {
    apiFetch.mockResolvedValue([{ id: 'u9', username: 'zoe', avatar_color: 'blue', avatar_initials: 'ZO' }])
    actions.sendFriendRequest.mockRejectedValue(new Error('409'))
    renderClient()
    fireEvent.change(screen.getByPlaceholderText('searchPlaceholder'), { target: { value: 'zo' } })
    fireEvent.click(screen.getByRole('button', { name: 'search' }))
    fireEvent.click(await screen.findByRole('button', { name: 'addFriend' }))
    await waitFor(() => expect(announced('alert', 'sendError')).toBe(true))
  })

  it('si no se pudieron leer las solicitudes, lo dice y ofrece «Reintentar»', () => {
    renderClient({ pendingRequests: [], pendingError: true })
    const alert = screen.getAllByRole('alert').find((a) => a.textContent?.includes('pendingLoadError'))
    expect(alert).toBeTruthy()
    fireEvent.click(within(alert as HTMLElement).getByRole('button', { name: 'tryAgain' }))
    expect(refresh).toHaveBeenCalled()
  })
})
