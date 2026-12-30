// ============================================================
// KULTURA — El detalle de un grupo en «Sala» (fase 8.5 G3): la cabecera
// (franja, `h1` entero, «Grupo privado», número de miembros), «Unirse» /
// «Salir del grupo» con confirmación, e «Invitar amigos» con el foco a la
// siguiente fila o al título (B12) y los errores por fila.
// ============================================================

import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import type { InvitableFriend } from '@/lib/groups/client'

const client = vi.hoisted(() => ({
  setGroupMembership: vi.fn(),
  fetchInvitableFriends: vi.fn(),
  inviteToGroup: vi.fn(),
}))
const router = vi.hoisted(() => ({ refresh: vi.fn(), push: vi.fn() }))
const toast = vi.hoisted(() => ({ show: vi.fn() }))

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
vi.mock('@/lib/groups/client', () => client)
vi.mock('@/components/ui/ToastProvider', () => ({ useToastContext: () => toast }))
vi.mock('@/components/social/ReportButton', () => ({
  ReportButton: (props: { targetType: string; skin?: string }) => <button type="button" data-report={props.skin}>report</button>,
}))

import { ApiError } from '@/lib/api/client'
import { GROUP_ERRORS } from '@/lib/groups/errors'
import { SalaGroupDetail, groupBand, type SalaGroupDetailProps } from '@/components/groups/sala/SalaGroupDetail'

const GROUP = {
  id: 'g1',
  name: 'Un club con un nombre larguísimo que no se recorta nunca',
  description: 'Leemos juntos',
  coverColor: '#E82020',
  icon: null,
  isPublic: true,
}

function renderDetail(props: Partial<SalaGroupDetailProps> = {}) {
  return render(
    <SalaGroupDetail group={GROUP} memberCount={35} isMember={false} isOwner={false} canJoin {...props}>
      <div data-testid="body" />
    </SalaGroupDetail>
  )
}

function friend(id: string, username: string): InvitableFriend {
  return { id, username, avatarColor: '#123456', avatarInitials: username.slice(0, 2).toUpperCase() } as InvitableFriend
}

beforeEach(() => {
  for (const fn of Object.values(client)) fn.mockReset()
  router.refresh.mockReset()
  router.push.mockReset()
  toast.show.mockReset()
})

describe('SalaGroupDetail (G3): cabecera', () => {
  it('franja con el color y su tinta, `h1` con el nombre entero, número real de miembros, descripción y el cuerpo de hoy', () => {
    renderDetail()
    const h1 = screen.getByRole('heading', { level: 1 })
    expect(h1.textContent).toBe(GROUP.name)
    expect(h1.className).not.toContain('truncate')
    const band = document.querySelector<HTMLElement>('[data-sala-group-band]')!
    expect(band.style.backgroundColor).not.toBe('')
    expect(document.querySelector('[data-sala-group-facts]')!.textContent).toBe('groups.membersCount(35)')
    expect(screen.getByText('Leemos juntos')).toBeTruthy()
    expect(screen.getByTestId('body')).toBeTruthy()
    expect(document.querySelector('[data-sala-group-icon]')!.getAttribute('aria-hidden')).toBe('true')
  })

  it('privado: «Grupo privado» en texto antes del número', () => {
    renderDetail({ group: { ...GROUP, isPublic: false } })
    expect(document.querySelector('[data-sala-group-facts]')!.textContent).toBe('groups.sala.privateGroup · , groups.membersCount(35)')
  })

  it('un color que no se puede leer (una variable) cae al panel', () => {
    expect(groupBand('var(--accent-pink)')).toBeNull()
    expect(groupBand('#E82020')).toMatchObject({ backgroundColor: '#E82020' })
  })

  it('el dueño: «Invitar amigos», sin «Unirse» ni «Denunciar»; los demás: «Unirse» y «Denunciar» de «Sala»', () => {
    const { unmount } = renderDetail({ isOwner: true, isMember: true })
    expect(screen.getByRole('button', { name: 'groups.inviteFriends' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'groups.joinGroup' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'report' })).toBeNull()
    unmount()
    renderDetail()
    expect(screen.queryByRole('button', { name: 'groups.inviteFriends' })).toBeNull()
    expect(screen.getByRole('button', { name: 'groups.joinGroup' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'report' }).getAttribute('data-report')).toBe('sala')
  })

  it('sin poder unirse (privado ajeno): ni «Unirse» ni «Salir»', () => {
    renderDetail({ canJoin: false })
    expect(screen.queryByRole('button', { name: /groups\.(joinGroup|leaveGroup)/ })).toBeNull()
  })
})

describe('SalaGroupDetail (G3): unirse y salir', () => {
  it('unirse: acción explícita, se anuncia y refresca', async () => {
    client.setGroupMembership.mockResolvedValueOnce({ joined: true })
    renderDetail()
    fireEvent.click(screen.getByRole('button', { name: 'groups.joinGroup' }))
    await waitFor(() => expect(client.setGroupMembership).toHaveBeenCalledWith('g1', 'join'))
    await waitFor(() =>
      expect(screen.getAllByRole('status').some((s) => s.textContent === `groups.joinedNamed(${GROUP.name})`)).toBe(true)
    )
    expect(router.refresh).toHaveBeenCalled()
  })

  it('vetado: el motivo en un `alert`', async () => {
    client.setGroupMembership.mockRejectedValueOnce(new ApiError('forbidden', 403, { message: GROUP_ERRORS.joinNotAllowed }))
    renderDetail()
    fireEvent.click(screen.getByRole('button', { name: 'groups.joinGroup' }))
    await waitFor(() =>
      expect(screen.getAllByRole('alert').some((a) => a.textContent === 'groups.joinNotAllowed')).toBe(true)
    )
  })

  it('salir de un público: confirma en un `alertdialog` (foco en Cancelar), sale, lo dice y se queda', async () => {
    client.setGroupMembership.mockResolvedValueOnce({ joined: false })
    renderDetail({ isMember: true })
    fireEvent.click(screen.getByRole('button', { name: 'groups.leaveGroup' }))
    const dialog = await screen.findByRole('alertdialog')
    expect(dialog.textContent).toContain('groups.leaveConfirmBodyPublic')
    await waitFor(() => expect(document.activeElement?.textContent).toBe('groups.leaveCancel'))
    fireEvent.click(within(dialog).getByRole('button', { name: 'groups.leaveGroup' }))
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
    expect(client.setGroupMembership).toHaveBeenCalledWith('g1', 'leave')
    expect(screen.getAllByRole('status').some((s) => s.textContent === `groups.leftNamed(${GROUP.name})`)).toBe(true)
    expect(router.push).not.toHaveBeenCalled()
  })

  it('salir de un privado: avisa de la invitación y vuelve a /groups', async () => {
    client.setGroupMembership.mockResolvedValueOnce({ joined: false })
    renderDetail({ isMember: true, group: { ...GROUP, isPublic: false } })
    fireEvent.click(screen.getByRole('button', { name: 'groups.leaveGroup' }))
    const dialog = await screen.findByRole('alertdialog')
    expect(dialog.textContent).toContain('groups.leaveConfirmBodyPrivate')
    fireEvent.click(within(dialog).getByRole('button', { name: 'groups.leaveGroup' }))
    await waitFor(() => expect(router.push).toHaveBeenCalledWith('/groups'))
  })

  it('si salir falla, el error dentro del diálogo y el diálogo sigue', async () => {
    client.setGroupMembership.mockRejectedValueOnce(new ApiError('internal', 500))
    renderDetail({ isMember: true })
    fireEvent.click(screen.getByRole('button', { name: 'groups.leaveGroup' }))
    const dialog = await screen.findByRole('alertdialog')
    fireEvent.click(within(dialog).getByRole('button', { name: 'groups.leaveGroup' }))
    await waitFor(() => expect(dialog.textContent).toContain('groups.leaveGroupError'))
    expect(screen.getByRole('alertdialog')).toBeTruthy()
  })
})

describe('SalaGroupDetail (G3): invitar amigos', () => {
  async function openInvite(list: InvitableFriend[]) {
    client.fetchInvitableFriends.mockResolvedValueOnce(list)
    renderDetail({ isOwner: true, isMember: true })
    fireEvent.click(screen.getByRole('button', { name: 'groups.inviteFriends' }))
    return screen.findByRole('dialog')
  }

  it('cada amigo en su fila con «Invitar a @x»; al invitar, la fila se va, se anuncia y el foco va a la siguiente', async () => {
    const dialog = await openInvite([friend('f1', 'ana'), friend('f2', 'bruno'), friend('f3', 'carla')])
    const list = await within(dialog).findByRole('list', { name: 'groups.inviteFriends' })
    expect(within(list).getAllByRole('button').map((b) => b.getAttribute('aria-label'))).toEqual([
      'groups.sala.inviteNamed(ana)',
      'groups.sala.inviteNamed(bruno)',
      'groups.sala.inviteNamed(carla)',
    ])
    client.inviteToGroup.mockResolvedValueOnce(undefined)
    fireEvent.click(within(list).getByRole('button', { name: 'groups.sala.inviteNamed(bruno)' }))
    await waitFor(() => expect(within(list).queryByRole('button', { name: 'groups.sala.inviteNamed(bruno)' })).toBeNull())
    expect(client.inviteToGroup).toHaveBeenCalledWith('g1', 'f2')
    await waitFor(() => expect(document.activeElement?.getAttribute('aria-label')).toBe('groups.sala.inviteNamed(carla)'))
    expect(within(dialog).getAllByRole('status').some((s) => s.textContent === 'groups.sala.invitedNamed(bruno)')).toBe(true)
  })

  it('la última: el foco va a la anterior; sin nadie más, al título y «No quedan amigos por invitar»', async () => {
    const dialog = await openInvite([friend('f1', 'ana'), friend('f2', 'bruno')])
    client.inviteToGroup.mockResolvedValue(undefined)
    fireEvent.click(await within(dialog).findByRole('button', { name: 'groups.sala.inviteNamed(bruno)' }))
    await waitFor(() => expect(document.activeElement?.getAttribute('aria-label')).toBe('groups.sala.inviteNamed(ana)'))
    fireEvent.click(within(dialog).getByRole('button', { name: 'groups.sala.inviteNamed(ana)' }))
    await waitFor(() => expect(document.activeElement?.textContent).toBe('groups.inviteFriends'))
    expect(document.activeElement?.id).toBe(dialog.getAttribute('aria-labelledby'))
    expect(dialog.textContent).toContain('groups.sala.inviteNoneLeft')
  })

  it('si falla, el motivo se queda en su fila, la describe y se anuncia; el foco no se mueve', async () => {
    const dialog = await openInvite([friend('f1', 'ana')])
    const button = await within(dialog).findByRole('button', { name: 'groups.sala.inviteNamed(ana)' })
    client.inviteToGroup.mockRejectedValueOnce(new ApiError('conflict', 409, { message: GROUP_ERRORS.invitationPending }))
    button.focus()
    await act(async () => {
      fireEvent.click(button)
    })
    await waitFor(() => expect(dialog.textContent).toContain('groups.sala.inviteAlreadyPending(ana)'))
    const described = document.getElementById(button.getAttribute('aria-describedby')!)
    expect(described?.textContent).toBe('groups.sala.inviteAlreadyPending(ana)')
    expect(within(dialog).getAllByRole('alert').some((a) => a.textContent === 'groups.sala.inviteAlreadyPending(ana)')).toBe(true)
    expect(document.activeElement).toBe(button)
  })

  it('ya es miembro y otros errores tienen su texto', async () => {
    const dialog = await openInvite([friend('f1', 'ana'), friend('f2', 'bruno')])
    client.inviteToGroup
      .mockRejectedValueOnce(new ApiError('conflict', 409, { message: GROUP_ERRORS.alreadyMember }))
      .mockRejectedValueOnce(new ApiError('internal', 500))
    fireEvent.click(await within(dialog).findByRole('button', { name: 'groups.sala.inviteNamed(ana)' }))
    await waitFor(() => expect(dialog.textContent).toContain('groups.sala.inviteAlreadyMember(ana)'))
    fireEvent.click(within(dialog).getByRole('button', { name: 'groups.sala.inviteNamed(bruno)' }))
    await waitFor(() => expect(dialog.textContent).toContain('groups.sala.inviteRowError(bruno)'))
  })

  it('sin amigos: «No tienes amigos para invitar»; si falla la carga, aviso con «Reintentar»', async () => {
    client.fetchInvitableFriends.mockRejectedValueOnce(new Error('boom'))
    renderDetail({ isOwner: true, isMember: true })
    fireEvent.click(screen.getByRole('button', { name: 'groups.inviteFriends' }))
    const dialog = await screen.findByRole('dialog')
    await waitFor(() => expect(dialog.textContent).toContain('groups.sala.inviteLoadError'))
    client.fetchInvitableFriends.mockResolvedValueOnce([])
    fireEvent.click(within(dialog).getByRole('button', { name: 'errors.tryAgain' }))
    await waitFor(() => expect(dialog.textContent).toContain('groups.noInvitableFriends'))
    expect(within(dialog).getByRole('link', { name: 'chat.sala.goToFriends' })).toHaveAttribute('href', expect.stringContaining('/friends'))
  })
})
