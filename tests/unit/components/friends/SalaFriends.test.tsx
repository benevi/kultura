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
  sendFriendRequest: vi.fn(),
  respondToFriendRequest: vi.fn(),
  removeFriend: vi.fn(),
  unblockUser: vi.fn(),
}))
const refresh = vi.hoisted(() => vi.fn())
const apiFetch = vi.hoisted(() => vi.fn())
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
vi.mock('@/lib/api/client', () => ({ apiFetch }))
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
  apiFetch.mockReset()
})

describe('SalaFriends (AM1)', () => {
  it('`h1` «Amigos», un `h2` por sección y tres listas con nombre', () => {
    renderFriends()
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('friends.title')
    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual([
      'friends.sala.searchTitle',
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
    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual([
      'friends.sala.searchTitle',
      'friends.myFriends',
    ])
    expect(screen.getByRole('heading', { level: 3 }).textContent).toBe('friends.noFriends')
    expect(screen.queryByRole('list')).toBeNull()
  })

  it('si no se pudieron leer las solicitudes, lo dice y ofrece «Reintentar»', () => {
    renderFriends({ received: [], sent: [], pendingError: true })
    expect(screen.getByText('friends.pendingLoadError')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'errors.tryAgain' }))
    expect(refresh).toHaveBeenCalled()
  })

  it('tras «Reintentar», las solicitudes y los bloqueados que llegan se pintan', () => {
    const blocked = [{ id: 'b1', username: 'pesado', avatarColor: 'blue', avatarInitials: 'PE' }] as never
    const { rerender } = renderFriends({ received: [], sent: [], pendingError: true, blockedError: true })
    expect(screen.queryByText('@pesado')).toBeNull()
    rerender(<SalaFriends friends={FRIENDS} received={RECEIVED} sent={SENT} pendingError={false} blocked={blocked} />)
    expect(screen.queryByText('friends.pendingLoadError')).toBeNull()
    expect(document.body.textContent).toContain(RECEIVED[0].otherUser!.username)
    expect(document.body.textContent).toContain(SENT[0].otherUser!.username)
    expect(document.body.textContent).toContain('pesado')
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

  describe('AM3 · buscar', () => {
    const found = (id: string, username: string) => ({ id, username, avatar_color: 'blue', avatar_initials: 'XX' })
    const field = () => screen.getByRole('searchbox', { name: /friends\.sala\.searchLabel/ })
    async function search(q: string) {
      fireEvent.change(field(), { target: { value: q } })
      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: 'friends.search' }))
      })
    }
    const results = () => screen.getByRole('list', { name: 'friends.sala.resultsLabel' })

    it('etiqueta a la vista; con una letra no busca ni dice «nadie»: dice que hacen falta 2', async () => {
      renderFriends()
      expect(screen.getByText('friends.sala.searchLabel')).toBeTruthy()
      await search('a')
      expect(apiFetch).not.toHaveBeenCalled()
      expect(screen.getByText('friends.sala.searchTooShort')).toBeTruthy()
      expect(screen.queryByText('friends.noUserFound')).toBeNull()
      expect(document.activeElement).toBe(field())
    })

    it('cada resultado dice su estado real, sacado de las listas', async () => {
      apiFetch.mockResolvedValue([
        found('u-lucia', 'lucia'),
        found('u-marta', 'marta'),
        found('u-pau', 'pau'),
        found('u-zz', 'zz_nueva'),
      ])
      renderFriends()
      await search('  a z ')
      expect(apiFetch).toHaveBeenCalledWith('/api/users/search?q=a%20z')
      const filas = within(results()).getAllByRole('listitem')
      expect(within(filas[0]).getByText('friends.youAreFriends')).toBeTruthy()
      expect(within(filas[0]).queryByRole('button')).toBeNull()
      expect(within(filas[1]).getByText('friends.requestSentNotice')).toBeTruthy()
      expect(within(filas[1]).getByRole('button', { name: 'friends.sala.cancelNamed(marta)' })).toBeTruthy()
      expect(within(filas[2]).getByText('friends.requestReceived')).toBeTruthy()
      expect(within(filas[2]).getByRole('button', { name: 'friends.sala.acceptNamed(pau)' })).toBeTruthy()
      expect(within(filas[3]).getByRole('button', { name: 'friends.sala.addNamed(zz_nueva)' }).textContent).toBe('friends.addFriend')
      expect(announced('status', 'friends.sala.resultsCount(4)')).toBe(true)
    })

    it('sin resultados lo dice y lo anuncia', async () => {
      apiFetch.mockResolvedValue([])
      renderFriends()
      await search('qq')
      expect(screen.getAllByText('friends.noUserFound').length).toBeGreaterThan(0)
      expect(announced('status', 'friends.noUserFound')).toBe(true)
    })

    it('«Añadir amigo» pasa a «Solicitud enviada», sale en las enviadas y el foco va a «Cancelar solicitud»', async () => {
      apiFetch.mockResolvedValue([found('u-zz', 'zz_nueva')])
      actions.sendFriendRequest.mockResolvedValue('s9')
      renderFriends()
      await search('zz')
      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: 'friends.sala.addNamed(zz_nueva)' }))
      })
      expect(actions.sendFriendRequest).toHaveBeenCalledWith('u-zz')
      expect(within(results()).getByText('friends.requestSentNotice', { selector: 'span' })).toBeTruthy()
      expect(names('friends.sala.sentTitle')).toEqual(['@zz_nueva', '@marta'])
      await waitFor(() =>
        expect(document.activeElement).toBe(
          within(results()).getByRole('button', { name: 'friends.sala.cancelNamed(zz_nueva)' })
        )
      )
      expect(announced('status', 'friends.requestSentNotice')).toBe(true)
    })

    it('«Aceptar» en un resultado la pasa a «Mis amigos» y el foco va a «Sois amigos»', async () => {
      apiFetch.mockResolvedValue([found('u-pau', 'pau')])
      actions.respondToFriendRequest.mockResolvedValue(undefined)
      renderFriends()
      await search('pa')
      await act(async () => {
        fireEvent.click(within(results()).getByRole('button', { name: 'friends.sala.acceptNamed(pau)' }))
      })
      expect(actions.respondToFriendRequest).toHaveBeenCalledWith('r1', 'accept')
      expect(names('friends.myFriends')).toContain('@pau')
      expect(names('friends.sala.receivedTitle')).toEqual(['@nora'])
      await waitFor(() => expect(document.activeElement).toBe(within(results()).getByText('friends.youAreFriends')))
    })

    it('si falla una acción, el resultado lo dice y lo anuncia, sin un «Reintentar» que repita el botón, y el foco sigue en él', async () => {
      apiFetch.mockResolvedValue([found('u-zz', 'zz_nueva')])
      actions.sendFriendRequest.mockRejectedValue(new Error('500'))
      renderFriends()
      await search('zz')
      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: 'friends.sala.addNamed(zz_nueva)' }))
      })
      const fila = within(results()).getByRole('listitem')
      expect(within(fila).getByText('friends.sala.sendErrorAgain', { selector: ':not(.sr-only)' })).toBeTruthy()
      expect(within(fila).queryByRole('button', { name: 'errors.tryAgain' })).toBeNull()
      expect(within(fila).getAllByRole('button')).toHaveLength(1)
      expect(announced('alert', 'friends.sala.sendErrorAgain')).toBe(true)
      const boton = within(fila).getByRole('button', { name: 'friends.sala.addNamed(zz_nueva)' })
      await waitFor(() => expect(document.activeElement).toBe(boton))

      // Con el mismo botón se vuelve a intentar.
      actions.sendFriendRequest.mockResolvedValue('s9')
      await act(async () => {
        fireEvent.click(boton)
      })
      expect(within(results()).queryByText('friends.sala.sendErrorAgain', { selector: ':not(.sr-only)' })).toBeNull()
      expect(within(results()).getByText('friends.requestSentNotice', { selector: 'span' })).toBeTruthy()
    })

    it('si falla la búsqueda, lo dice, lo anuncia y «Reintentar» vuelve a buscar', async () => {
      apiFetch.mockRejectedValueOnce(new Error('500')).mockResolvedValueOnce([found('u-zz', 'zz_nueva')])
      renderFriends()
      await search('zz')
      expect(announced('alert', 'friends.searchError')).toBe(true)
      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: 'errors.tryAgain' }))
      })
      expect(within(results()).getByRole('link', { name: '@zz_nueva' })).toBeTruthy()
    })
  })

  describe('AM4 · bloqueados y Grupos', () => {
    const BLOCKED = [
      { id: 'b1', username: 'bruno', avatarColor: 'red', avatarInitials: 'BR' },
      { id: 'b2', username: 'olga', avatarColor: 'green', avatarInitials: 'OL' },
    ]
    const blockedList = () => screen.getByRole('list', { name: 'friends.sala.blockedTitle' })

    it('«Grupos» es un enlace en la cabecera', () => {
      renderFriends()
      const link = screen.getByRole('link', { name: 'friends.groups' })
      expect(link.getAttribute('href')).toBe('/groups')
      expect(link.closest('header')).toBeTruthy()
    })

    it('sin nadie bloqueado ni error, no sale la sección', () => {
      renderFriends()
      expect(screen.queryByRole('heading', { name: 'friends.sala.blockedTitle' })).toBeNull()
    })

    it('«Personas bloqueadas»: `h2`, lista con nombre y «Desbloquear a @x»', () => {
      renderFriends({ blocked: BLOCKED })
      expect(screen.getByRole('heading', { level: 2, name: 'friends.sala.blockedTitle' })).toBeTruthy()
      const rows = within(blockedList()).getAllByRole('listitem')
      expect(rows).toHaveLength(2)
      expect(within(rows[0]).getByRole('button', { name: 'friends.sala.unblockNamed(bruno)' }).textContent).toBe('moderation.unblock')
    })

    it('desbloquear: la fila sale, se anuncia y el foco va a la siguiente; con la última, al `h2`, que dice que ya no hay nadie', async () => {
      actions.unblockUser.mockResolvedValue(undefined)
      renderFriends({ blocked: BLOCKED })
      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: 'friends.sala.unblockNamed(bruno)' }))
      })
      expect(actions.unblockUser).toHaveBeenCalledWith('b1')
      expect(announced('status', 'moderation.unblockedUser(@bruno)')).toBe(true)
      const olga = screen.getByRole('button', { name: 'friends.sala.unblockNamed(olga)' })
      await waitFor(() => expect(document.activeElement).toBe(olga))
      await act(async () => {
        fireEvent.click(olga)
      })
      const heading = screen.getByRole('heading', { level: 2, name: 'friends.sala.blockedTitle' })
      await waitFor(() => expect(document.activeElement).toBe(heading))
      expect(screen.getByText('friends.sala.blockedEmpty')).toBeTruthy()
    })

    it('si falla, la fila se queda, el aviso remite a «Desbloquear» sin «Reintentar», se anuncia y el foco sigue en el botón', async () => {
      actions.unblockUser.mockRejectedValueOnce(new Error('500')).mockResolvedValueOnce(undefined)
      renderFriends({ blocked: BLOCKED })
      const boton = screen.getByRole('button', { name: 'friends.sala.unblockNamed(bruno)' })
      boton.focus()
      await act(async () => {
        fireEvent.click(boton)
      })
      const fila = within(blockedList()).getAllByRole('listitem')[0]
      expect(within(fila).getByText('friends.sala.unblockErrorAgain', { selector: ':not(.sr-only)' })).toBeTruthy()
      expect(within(fila).getAllByRole('button')).toHaveLength(1)
      expect(screen.queryByRole('button', { name: 'errors.tryAgain' })).toBeNull()
      expect(announced('alert', 'friends.sala.unblockErrorAgain')).toBe(true)
      expect(document.activeElement).toBe(boton)
      await act(async () => {
        fireEvent.click(boton)
      })
      expect(within(blockedList()).getAllByRole('listitem')).toHaveLength(1)
      expect(announced('alert', 'friends.sala.unblockErrorAgain')).toBe(false)
    })

    it('si no se pudieron leer, la sección lo dice con «Reintentar»', () => {
      renderFriends({ blockedError: true })
      expect(screen.getByRole('heading', { level: 2, name: 'friends.sala.blockedTitle' })).toBeTruthy()
      expect(screen.getByText('friends.sala.blockedLoadError')).toBeTruthy()
      fireEvent.click(screen.getByRole('button', { name: 'errors.tryAgain' }))
      expect(refresh).toHaveBeenCalled()
    })
  })
})
