// ============================================================
// KULTURA — Amigos en «Sala» (fase 8.5 AM1): `h1` y un `h2` por sección,
// listas con nombre (recibidas, enviadas y «Mis amigos» por orden
// alfabético), «Cancelar solicitud» en las enviadas, «Dejar de ser amigos»
// confirmado, el vacío, y el foco y los errores de AM0b.
// ============================================================

import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import type { Friendship } from '@/types/user'

const actions = vi.hoisted(() => ({
  respondToFriendRequest: vi.fn(),
  removeFriend: vi.fn(),
}))
const refresh = vi.hoisted(() => vi.fn())
const offerPush = vi.hoisted(() => vi.fn())

vi.mock('@/i18n/navigation', () => ({
  Link: ({ href, children, className }: { href: string; children: React.ReactNode; className?: string }) => (
    <a href={href} className={className}>{children}</a>
  ),
  useRouter: () => ({ refresh }),
}))
vi.mock('next-intl', () => ({
  useTranslations: (ns?: string) => (key: string, v?: Record<string, unknown>) =>
    `${ns}.${key}${v ? `(${Object.values(v).join('|')})` : ''}`,
  useLocale: () => 'es',
}))
vi.mock('@/lib/social/actions', () => actions)
vi.mock('@/lib/push/offer', () => ({ offerPushInContext: offerPush }))
vi.mock('@/components/push/PushOffer', () => ({ PushOffer: () => null }))
vi.mock('@/lib/logger', () => ({ createLogger: () => ({ error: vi.fn(), warn: vi.fn(), info: vi.fn() }) }))

import { SalaFriends } from '@/components/friends/sala/SalaFriends'

function f(id: string, username: string, status: 'pending' | 'accepted'): Friendship {
  return {
    id,
    requesterId: 'x',
    receiverId: 'y',
    status,
    createdAt: '2026-10-01',
    otherUser: { id: `u-${username}`, username, avatarColor: 'blue', avatarInitials: username.slice(0, 2).toUpperCase(), createdAt: '' },
  }
}

const FRIENDS = [f('f1', 'zoe', 'accepted'), f('f2', 'Ana', 'accepted'), f('f3', 'lucia', 'accepted')]
const RECEIVED = [f('r1', 'pau', 'pending'), f('r2', 'nora', 'pending')]
const SENT = [f('s1', 'marta', 'pending')]

function renderFriends(props: Partial<React.ComponentProps<typeof SalaFriends>> = {}) {
  return render(<SalaFriends friends={FRIENDS} received={RECEIVED} sent={SENT} pendingError={false} {...props} />)
}

const list = (name: string) => screen.getByRole('list', { name })
const names = (name: string) => within(list(name)).getAllByRole('link').map((a) => a.textContent)
const announced = (role: 'status' | 'alert', text: string) =>
  screen.getAllByRole(role).some((el) => el.textContent?.includes(text))

beforeEach(() => {
  Object.values(actions).forEach((fn) => fn.mockReset())
  refresh.mockReset()
  offerPush.mockReset()
})

describe('SalaFriends (AM1)', () => {
  it('`h1` «Amigos», un `h2` por sección y tres listas con nombre', () => {
    renderFriends()
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('friends.title')
    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual([
      'friends.sala.receivedTitle',
      'friends.sala.sentTitle',
      'friends.myFriends',
    ])
    expect(names('friends.sala.receivedTitle')).toEqual(['@pau', '@nora'])
    expect(names('friends.sala.sentTitle')).toEqual(['@marta'])
  })

  it('«Mis amigos» por orden alfabético, sin distinguir mayúsculas', () => {
    renderFriends()
    expect(names('friends.myFriends')).toEqual(['@Ana', '@lucia', '@zoe'])
  })

  it('cada fila tiene un solo enlace (el avatar es decorativo) y botones que dicen a quién', () => {
    renderFriends()
    const fila = within(list('friends.sala.receivedTitle')).getAllByRole('listitem')[0]
    expect(within(fila).getAllByRole('link')).toHaveLength(1)
    expect(within(fila).getByRole('link')).toHaveAttribute('href', '/profile/pau')
    expect(within(fila).getByText('PA').closest('[aria-hidden="true"]')).toBeTruthy()
    expect(within(fila).getByRole('button', { name: 'friends.sala.acceptNamed(pau)' }).textContent).toBe('friends.accept')
    expect(within(fila).getByRole('button', { name: 'friends.sala.declineNamed(pau)' }).textContent).toBe('friends.decline')
    expect(screen.getByRole('button', { name: 'friends.sala.cancelNamed(marta)' }).textContent).toBe('friends.cancelRequest')
    expect(screen.getByRole('button', { name: 'friends.sala.unfriendNamed(Ana)' }).textContent).toBe('friends.unfriend')
  })

  it('aceptar la pasa a «Mis amigos» en su sitio, lo anuncia y el foco va a la siguiente solicitud', async () => {
    actions.respondToFriendRequest.mockResolvedValue(undefined)
    renderFriends()
    fireEvent.click(screen.getByRole('button', { name: 'friends.sala.acceptNamed(pau)' }))
    await waitFor(() => expect(names('friends.myFriends')).toEqual(['@Ana', '@lucia', '@pau', '@zoe']))
    expect(actions.respondToFriendRequest).toHaveBeenCalledWith('r1', 'accept')
    expect(announced('status', 'friends.nowFriends')).toBe(true)
    expect(offerPush).toHaveBeenCalledWith('friends')
    await waitFor(() =>
      expect(document.activeElement).toBe(screen.getByRole('button', { name: 'friends.sala.acceptNamed(nora)' }))
    )
  })

  it('rechazar NO la pasa a «Mis amigos»; con la última, el foco va a «Mis amigos»', async () => {
    actions.respondToFriendRequest.mockResolvedValue(undefined)
    renderFriends({ received: [RECEIVED[0]] })
    fireEvent.click(screen.getByRole('button', { name: 'friends.sala.declineNamed(pau)' }))
    await waitFor(() => expect(screen.queryByRole('list', { name: 'friends.sala.receivedTitle' })).toBeNull())
    expect(names('friends.myFriends')).not.toContain('@pau')
    expect(announced('status', 'friends.requestDeclined')).toBe(true)
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('heading', { name: 'friends.myFriends' })))
  })

  it('cancelar una solicitud enviada la quita sin confirmar y lo anuncia', async () => {
    actions.removeFriend.mockResolvedValue(undefined)
    renderFriends()
    fireEvent.click(screen.getByRole('button', { name: 'friends.sala.cancelNamed(marta)' }))
    expect(screen.queryByRole('alertdialog')).toBeNull()
    await waitFor(() => expect(screen.queryByRole('list', { name: 'friends.sala.sentTitle' })).toBeNull())
    expect(actions.removeFriend).toHaveBeenCalledWith('s1')
    expect(announced('status', 'friends.requestCancelled')).toBe(true)
  })

  it('si una acción falla, la fila se queda, el error se anuncia y se ve con «Reintentar»', async () => {
    actions.respondToFriendRequest.mockRejectedValueOnce(new Error('500')).mockResolvedValueOnce(undefined)
    renderFriends()
    const boton = screen.getByRole('button', { name: 'friends.sala.acceptNamed(pau)' })
    boton.focus()
    fireEvent.click(boton)
    await waitFor(() => expect(announced('alert', 'friends.acceptError')).toBe(true))
    const fila = within(list('friends.sala.receivedTitle')).getAllByRole('listitem')[0]
    expect(within(fila).getByText('friends.acceptError')).toBeTruthy()
    expect(document.activeElement).toBe(boton)
    fireEvent.click(within(fila).getByRole('button', { name: 'errors.tryAgain' }))
    await waitFor(() => expect(names('friends.myFriends')).toContain('@pau'))
  })

  it('«Dejar de ser amigos» pide confirmación con los textos del perfil y, al confirmar, lo quita', async () => {
    actions.removeFriend.mockResolvedValue(undefined)
    renderFriends()
    fireEvent.click(screen.getByRole('button', { name: 'friends.sala.unfriendNamed(lucia)' }))
    const dialogo = screen.getByRole('alertdialog')
    expect(within(dialogo).getByText('friends.unfriendConfirmTitle(lucia)')).toBeTruthy()
    expect(within(dialogo).getByText('friends.unfriendConfirmBody')).toBeTruthy()
    await act(async () => {
      fireEvent.click(within(dialogo).getByRole('button', { name: 'friends.unfriend' }))
    })
    expect(actions.removeFriend).toHaveBeenCalledWith('f3')
    expect(screen.queryByRole('alertdialog')).toBeNull()
    expect(names('friends.myFriends')).toEqual(['@Ana', '@zoe'])
    expect(announced('status', 'friends.unfriended')).toBe(true)
  })

  it('si falla dejar de ser amigos, el error va dentro del diálogo y sigue abierto', async () => {
    actions.removeFriend.mockRejectedValue(new Error('500'))
    renderFriends()
    fireEvent.click(screen.getByRole('button', { name: 'friends.sala.unfriendNamed(zoe)' }))
    await act(async () => {
      fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'friends.unfriend' }))
    })
    expect(within(screen.getByRole('alertdialog')).getByText('friends.unfriendError')).toBeTruthy()
    // Con el diálogo abierto el resto es inerte: la fila sigue ahí.
    expect(screen.getByText('@zoe')).toBeTruthy()
  })

  it('vacío: sin solicitudes ni amigos, «Mis amigos» con el estado vacío', () => {
    renderFriends({ friends: [], received: [], sent: [] })
    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual(['friends.myFriends'])
    expect(screen.getByRole('heading', { level: 3 }).textContent).toBe('friends.noFriends')
    expect(screen.queryByRole('list')).toBeNull()
  })

  it('si no se pudieron leer las solicitudes, lo dice y ofrece «Reintentar»', () => {
    renderFriends({ received: [], sent: [], pendingError: true })
    expect(screen.getByText('friends.pendingLoadError')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'errors.tryAgain' }))
    expect(refresh).toHaveBeenCalled()
  })

  it('AM2: «Invitar» con su `h2`, «Invitar amigos» y «Ver código QR»; sin enlace, no sale', async () => {
    const { unmount } = renderFriends({ inviteUrl: 'https://kultura.test/es/u/ana?ref=ana&inv=x' })
    expect(screen.getAllByRole('heading', { level: 2 })[0].textContent).toBe('friends.shareProfile')
    expect(screen.getByText('friends.sala.inviteHint')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'friends.sala.showQr' })).toBeTruthy()
    expect(await screen.findByRole('button', { name: 'invite.share' })).toBeTruthy()
    unmount()
    renderFriends({ inviteUrl: null })
    expect(screen.queryByRole('button', { name: 'friends.sala.showQr' })).toBeNull()
  })

  it('AM2: «Ver código QR» abre el diálogo con el QR y el enlace a la vista', async () => {
    const url = 'https://kultura.test/es/u/ana?ref=ana&inv=x'
    renderFriends({ inviteUrl: url })
    fireEvent.click(screen.getByRole('button', { name: 'friends.sala.showQr' }))
    const dialogo = await screen.findByRole('dialog')
    expect(within(dialogo).getByRole('img', { name: 'friends.sala.qrImageLabel' })).toBeTruthy()
    expect(within(dialogo).getByRole('textbox', { name: 'friends.sala.linkLabel' })).toHaveValue(url)
  })
})
