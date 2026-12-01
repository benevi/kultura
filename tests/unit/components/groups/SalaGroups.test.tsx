// ============================================================
// KULTURA — Grupos en «Sala» (fase 8.5 G1): `h1`, las dos vistas en la URL
// con `aria-current`, las invitaciones pendientes (aceptar, rechazar, foco y
// errores), «Mis grupos» por orden alfabético con sus datos, el vacío y
// «Crear grupo» (validación antes de enviar, foco al grupo nuevo).
// ============================================================

import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import type { MyGroup, PendingGroupInvitation } from '@/lib/social/groups'

const client = vi.hoisted(() => ({ respondToGroupInvitation: vi.fn(), createGroup: vi.fn() }))
const refresh = vi.hoisted(() => vi.fn())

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
    useRouter: () => ({ refresh }),
  }
})
vi.mock('next-intl', () => ({
  useTranslations: (ns?: string) => (key: string, v?: Record<string, unknown>) =>
    `${ns}.${key}${v ? `(${Object.values(v).join('|')})` : ''}`,
  useLocale: () => 'es',
}))
vi.mock('@/lib/groups/client', () => client)
vi.mock('@/lib/logger', () => ({ createLogger: () => ({ error: vi.fn(), warn: vi.fn(), info: vi.fn() }) }))
vi.mock('@/components/groups/sala/SalaDiscoverGroups', () => ({
  SalaDiscoverGroups: ({ headingId }: { headingId: string }) => <div data-testid="discover-sala" data-heading={headingId} />,
}))

import { ApiError } from '@/lib/api/client'
import { SalaGroups } from '@/components/groups/sala/SalaGroups'

function g(id: string, name: string, over: Partial<MyGroup> = {}): MyGroup {
  return { id, name, description: null, coverColor: '#123456', icon: null, isPublic: true, role: 'member', memberCount: 4, ...over }
}
function inv(id: string, groupName: string | null, over: Partial<PendingGroupInvitation> = {}): PendingGroupInvitation {
  return { id, groupId: `g-${id}`, groupName, icon: null, coverColor: null, readable: false, inviter: { username: 'lucia' }, ...over }
}

const GROUPS = [g('g1', 'zines'), g('g2', 'Club de cine', { role: 'owner', memberCount: 1, isPublic: false }), g('g3', 'ábaco')]
const INVITATIONS = [inv('i1', 'Club privado'), inv('i2', 'Club abierto', { readable: true }), inv('i3', null)]

function renderGroups(props: Partial<React.ComponentProps<typeof SalaGroups>> = {}) {
  return render(<SalaGroups view="mine" groups={GROUPS} invitations={INVITATIONS} invitationsError={false} {...props} />)
}

const list = (name: string) => screen.getByRole('list', { name })
const announced = (role: 'status' | 'alert', text: string) =>
  screen.getAllByRole(role).some((el) => el.textContent?.includes(text))

beforeEach(() => {
  client.respondToGroupInvitation.mockReset()
  client.createGroup.mockReset()
  refresh.mockReset()
})

describe('SalaGroups (G1): armazón', () => {
  it('`h1` «Grupos», vistas en un `nav` con la actual marcada y un `h2` por sección', () => {
    renderGroups()
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('groups.pageTitle')
    const nav = screen.getByRole('navigation', { name: 'groups.sala.viewsNav' })
    const links = within(nav).getAllByRole('link')
    expect(links.map((a) => [a.textContent, a.getAttribute('href'), a.getAttribute('aria-current')])).toEqual([
      ['groups.myGroupsTab', '/groups', 'page'],
      ['groups.discoverTab', '/groups?ver=descubrir', null],
    ])
    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual([
      'groups.sala.invitationsTitle',
      'groups.myGroupsTab',
    ])
  })

  it('vista Descubrir: la búsqueda en «Sala» con el `h2` como nombre, sin «Mis grupos» ni invitaciones', async () => {
    renderGroups({ view: 'discover' })
    const nav = screen.getByRole('navigation', { name: 'groups.sala.viewsNav' })
    expect(within(nav).getByRole('link', { name: 'groups.discoverTab' }).getAttribute('aria-current')).toBe('page')
    const discover = await screen.findByTestId('discover-sala')
    expect(document.getElementById(discover.dataset.heading!)?.textContent).toBe('groups.sala.discoverTitle')
    expect(screen.queryByRole('list', { name: 'groups.myGroupsTab' })).toBeNull()
    expect(screen.getByRole('heading', { level: 2 }).textContent).toBe('groups.sala.discoverTitle')
  })
})

describe('SalaGroups (G1): «Mis grupos»', () => {
  it('por orden alfabético, el nombre como único enlace y los datos en texto', () => {
    renderGroups()
    const rows = within(list('groups.myGroupsTab')).getAllByRole('listitem')
    expect(rows.map((r) => within(r).getAllByRole('link').map((a) => a.textContent))).toEqual([
      ['ábaco'],
      ['Club de cine'],
      ['zines'],
    ])
    expect(within(rows[1]).getByRole('link').getAttribute('href')).toBe('/groups/g2')
    expect(rows[1].textContent).toContain('groups.sala.owner')
    expect(rows[1].textContent).toContain('groups.membersCount(1)')
    expect(rows[1].textContent).toContain('groups.sala.privateNote')
    expect(rows[0].textContent).not.toContain('groups.sala.owner')
    // El icono es adorno.
    expect(rows[0].querySelector('[data-sala-group-icon]')?.getAttribute('aria-hidden')).toBe('true')
  })

  it('vacío: SalaBlockState con «Crear grupo» dentro y sin botón en la cabecera', () => {
    renderGroups({ groups: [], invitations: [] })
    expect(screen.getByRole('heading', { level: 3 }).textContent).toBe('friends.noGroups')
    expect(screen.getAllByRole('button', { name: 'friends.createGroup' })).toHaveLength(1)
  })

  it('sin invitaciones (ni error), no hay sección de invitaciones', () => {
    renderGroups({ invitations: [] })
    expect(screen.queryByRole('heading', { name: 'groups.sala.invitationsTitle' })).toBeNull()
  })
})

describe('SalaGroups (G1): invitaciones', () => {
  it('cada una con su grupo (enlace solo si se puede abrir), quién invita y botones con nombre', () => {
    renderGroups()
    const rows = within(list('groups.sala.invitationsTitle')).getAllByRole('listitem')
    expect(within(rows[0]).queryByRole('link')).toBeNull()
    expect(rows[0].textContent).toContain('Club privado')
    expect(rows[0].textContent).toContain('groups.sala.invitedBy(lucia)')
    expect(within(rows[1]).getByRole('link', { name: 'Club abierto' }).getAttribute('href')).toBe('/groups/g-i2')
    expect(rows[2].textContent).toContain('groups.sala.unnamedGroup')
    expect(within(rows[0]).getByRole('button', { name: 'notifications.acceptInvite(Club privado)' })).toBeTruthy()
    expect(within(rows[0]).getByRole('button', { name: 'notifications.rejectInvite(Club privado)' })).toBeTruthy()
  })

  it('aceptar: la fila se va, se anuncia, el grupo pasa a «Mis grupos» y el foco a la siguiente', async () => {
    client.respondToGroupInvitation.mockResolvedValue(undefined)
    renderGroups()
    fireEvent.click(screen.getByRole('button', { name: 'notifications.acceptInvite(Club privado)' }))
    await waitFor(() => expect(announced('status', 'notifications.inviteAcceptedNamed(Club privado)')).toBe(true))
    expect(client.respondToGroupInvitation).toHaveBeenCalledWith('i1', 'accept')
    expect(within(list('groups.myGroupsTab')).getAllByRole('link').map((a) => a.textContent)).toEqual([
      'ábaco',
      'Club de cine',
      'Club privado',
      'zines',
    ])
    // El foco lo mueve un efecto pasivo, que puede llegar después del anuncio.
    await waitFor(() =>
      expect(document.activeElement).toBe(screen.getByRole('button', { name: 'notifications.acceptInvite(Club abierto)' }))
    )
  })

  it('rechazar la última: la sección dice que no queda ninguna y el foco va a su `h2`', async () => {
    client.respondToGroupInvitation.mockResolvedValue(undefined)
    renderGroups({ invitations: [inv('i1', 'Club privado')] })
    fireEvent.click(screen.getByRole('button', { name: 'notifications.rejectInvite(Club privado)' }))
    await waitFor(() => expect(announced('status', 'notifications.inviteRejectedNamed(Club privado)')).toBe(true))
    expect(client.respondToGroupInvitation).toHaveBeenCalledWith('i1', 'reject')
    expect(screen.getByText('groups.sala.invitationsEmpty')).toBeTruthy()
    // El foco lo mueve un efecto pasivo, que puede llegar después del anuncio.
    await waitFor(() =>
      expect(document.activeElement).toBe(screen.getByRole('heading', { name: 'groups.sala.invitationsTitle' }))
    )
    expect(within(list('groups.myGroupsTab')).queryByText('Club privado')).toBeNull()
  })

  it('ya respondida (409): se quita y se dice', async () => {
    client.respondToGroupInvitation.mockRejectedValue(new ApiError('conflict', 409))
    renderGroups()
    fireEvent.click(screen.getByRole('button', { name: 'notifications.acceptInvite(Club privado)' }))
    await waitFor(() => expect(announced('status', 'notifications.inviteResolved')).toBe(true))
    expect(screen.queryByRole('button', { name: 'notifications.acceptInvite(Club privado)' })).toBeNull()
  })

  it('otro error: aviso en la fila con «Reintentar», sin mover el foco; reintentar funciona', async () => {
    client.respondToGroupInvitation.mockRejectedValueOnce(new Error('red')).mockResolvedValueOnce(undefined)
    renderGroups()
    const accept = screen.getByRole('button', { name: 'notifications.acceptInvite(Club privado)' })
    accept.focus()
    fireEvent.click(accept)
    await waitFor(() => expect(announced('alert', 'notifications.inviteActionError')).toBe(true))
    expect(document.activeElement).toBe(accept)
    const row = within(list('groups.sala.invitationsTitle')).getAllByRole('listitem')[0]
    fireEvent.click(within(row).getByRole('button', { name: 'errors.tryAgain' }))
    await waitFor(() => expect(announced('status', 'notifications.inviteAcceptedNamed(Club privado)')).toBe(true))
  })

  it('si no se pudieron leer: aviso con «Reintentar» que refresca', () => {
    renderGroups({ invitations: [], invitationsError: true })
    expect(screen.getByText('groups.sala.invitationsLoadError')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'errors.tryAgain' }))
    expect(refresh).toHaveBeenCalled()
  })
})

describe('SalaGroups (G1): crear grupo', () => {
  async function openDialog() {
    fireEvent.click(screen.getByRole('button', { name: 'friends.createGroup' }))
    return screen.findByRole('dialog', { name: 'groups.sala.createTitle' })
  }

  it('con una letra no envía: error en el campo y el foco en él (B11)', async () => {
    renderGroups()
    const dialog = await openDialog()
    const name = within(dialog).getByRole('textbox', { name: /friends.groupName/ })
    fireEvent.change(name, { target: { value: 'a' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'friends.createGroup' }))
    await waitFor(() => expect(dialog.textContent).toContain('groups.sala.nameTooShort'))
    expect(client.createGroup).not.toHaveBeenCalled()
    expect(document.activeElement).toBe(name)
  })

  it('«Cancelar» primero (B10), icono y visibilidad con radios', async () => {
    renderGroups()
    const dialog = await openDialog()
    const buttons = within(dialog).getAllByRole('button').map((b) => b.textContent)
    expect(buttons.indexOf('common.cancel')).toBeLessThan(buttons.indexOf('friends.createGroup'))
    expect(within(dialog).getByRole('group', { name: 'groups.groupIcon' })).toBeTruthy()
    expect(within(dialog).getByRole('radio', { name: /groups.public/ })).toHaveProperty('checked', true)
    expect(within(dialog).getByRole('radio', { name: /groups.private/ })).toBeTruthy()
  })

  it('al crear: se envía, se cierra, entra en su sitio, se anuncia y el foco va a su enlace', async () => {
    client.createGroup.mockResolvedValue({
      id: 'nuevo',
      ownerId: 'u1',
      name: 'Club nuevo',
      description: 'algo',
      coverColor: '#E82020',
      icon: null,
      isPublic: false,
      createdAt: '2026-12-01',
      memberRole: 'owner',
    })
    renderGroups()
    const dialog = await openDialog()
    fireEvent.change(within(dialog).getByRole('textbox', { name: /friends.groupName/ }), { target: { value: '  Club nuevo ' } })
    fireEvent.change(within(dialog).getByRole('textbox', { name: /friends.groupDescription/ }), { target: { value: 'algo' } })
    fireEvent.click(within(dialog).getByRole('radio', { name: /groups.private/ }))
    await act(async () => {
      fireEvent.click(within(dialog).getByRole('button', { name: 'friends.createGroup' }))
    })
    expect(client.createGroup).toHaveBeenCalledWith({ name: 'Club nuevo', description: 'algo', is_public: false, icon: null })
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(announced('status', 'groups.sala.created(Club nuevo)')).toBe(true)
    const link = within(list('groups.myGroupsTab')).getByRole('link', { name: 'Club nuevo' })
    await waitFor(() => expect(document.activeElement).toBe(link))
  })

  it('si falla el alta, el error dentro del diálogo y sigue abierto', async () => {
    client.createGroup.mockRejectedValue(new Error('boom'))
    renderGroups()
    const dialog = await openDialog()
    fireEvent.change(within(dialog).getByRole('textbox', { name: /friends.groupName/ }), { target: { value: 'Club' } })
    await act(async () => {
      fireEvent.click(within(dialog).getByRole('button', { name: 'friends.createGroup' }))
    })
    await waitFor(() => expect(dialog.textContent).toContain('friends.groupError'))
    expect(screen.getByRole('dialog')).toBeTruthy()
  })
})
