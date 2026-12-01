// ============================================================
// KULTURA — Gestión del grupo en «Sala» (fase 8.5 G6): «Editar grupo» con el
// formulario de crear relleno (la cabecera cambia al momento, se anuncia y el
// foco vuelve al botón) y «Eliminar grupo» con confirmación que nombra el
// grupo (a /groups con aviso; si falla, el error dentro del diálogo).
// ============================================================

import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { describe, it, expect, vi, beforeEach } from 'vitest'

const client = vi.hoisted(() => ({
  setGroupMembership: vi.fn(),
  fetchInvitableFriends: vi.fn(),
  inviteToGroup: vi.fn(),
  updateGroup: vi.fn(),
  deleteGroup: vi.fn(),
  createGroup: vi.fn(),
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
  ReportButton: () => <button type="button">report</button>,
}))

import { ApiError } from '@/lib/api/client'
import { SalaGroupDetail } from '@/components/groups/sala/SalaGroupDetail'

const GROUP = {
  id: 'g1',
  name: 'Club de cine',
  description: 'Una al mes',
  coverColor: '#E82020',
  icon: null,
  isPublic: true,
}

function renderOwner(isOwner = true) {
  return render(<SalaGroupDetail group={GROUP} memberCount={3} isMember isOwner={isOwner} canJoin />)
}

const editButton = () => screen.getByRole('button', { name: 'groups.sala.editGroup' })
const deleteButton = () => screen.getByRole('button', { name: 'groups.sala.deleteGroup' })

async function openEdit() {
  // En el navegador el clic deja el foco en el botón; jsdom no.
  editButton().focus()
  fireEvent.click(editButton())
  return screen.findByRole('dialog', { name: 'groups.sala.editGroup' })
}

beforeEach(() => {
  for (const fn of Object.values(client)) fn.mockReset()
  router.refresh.mockReset()
  router.push.mockReset()
  toast.show.mockReset()
})

describe('SalaGroupManage (G6)', () => {
  it('solo el dueño ve «Editar grupo» y «Eliminar grupo», que abren diálogo', () => {
    renderOwner(false)
    expect(screen.queryByRole('button', { name: 'groups.sala.editGroup' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'groups.sala.deleteGroup' })).toBeNull()
    renderOwner()
    expect(editButton().getAttribute('aria-haspopup')).toBe('dialog')
    expect(deleteButton().getAttribute('aria-haspopup')).toBe('dialog')
  })

  it('editar: el formulario llega relleno; al guardar se manda todo, la cabecera cambia, se anuncia y el foco vuelve', async () => {
    client.updateGroup.mockResolvedValue({ ...GROUP, ownerId: 'u1', createdAt: 'x', name: 'Club de series', description: null, isPublic: false })
    renderOwner()
    const dialog = await openEdit()
    const name = within(dialog).getByRole('textbox', { name: /friends.groupName/ }) as HTMLInputElement
    expect(name.value).toBe('Club de cine')
    expect((within(dialog).getByRole('textbox', { name: /friends.groupDescription/ }) as HTMLTextAreaElement).value).toBe('Una al mes')
    expect((within(dialog).getByRole('radio', { name: /groups.public/ }) as HTMLInputElement).checked).toBe(true)

    fireEvent.change(name, { target: { value: '  Club de series ' } })
    fireEvent.change(within(dialog).getByRole('textbox', { name: /friends.groupDescription/ }), { target: { value: '' } })
    fireEvent.click(within(dialog).getByRole('radio', { name: /groups.private/ }))
    fireEvent.click(within(dialog).getByRole('button', { name: 'groups.sala.save' }))

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(client.updateGroup).toHaveBeenCalledWith('g1', { name: 'Club de series', description: '', is_public: false, icon: null })
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Club de series')
    expect(document.querySelector('[data-sala-group-facts]')!.textContent).toContain('groups.sala.privateGroup')
    expect(document.querySelector('[data-sala-group-description]')).toBeNull()
    expect(document.querySelector('[data-sala-group-manage-status]')!.textContent).toBe('groups.sala.saved')
    expect(router.refresh).toHaveBeenCalled()
    await waitFor(() => expect(document.activeElement).toBe(editButton()))
  })

  it('editar: un nombre viejo de más de 60 lo dice el campo, con el foco en él, y no se envía', async () => {
    render(<SalaGroupDetail group={{ ...GROUP, name: 'x'.repeat(70) }} memberCount={3} isMember isOwner canJoin />)
    const dialog = await openEdit()
    fireEvent.click(within(dialog).getByRole('button', { name: 'groups.sala.save' }))
    const name = within(dialog).getByRole('textbox', { name: /friends.groupName/ })
    await waitFor(() => expect(dialog.textContent).toContain('groups.sala.nameTooLong'))
    expect(document.activeElement).toBe(name)
    expect(client.updateGroup).not.toHaveBeenCalled()
  })

  it('editar: si falla, el error dentro del diálogo y lo escrito se queda', async () => {
    client.updateGroup.mockRejectedValue(new Error('500'))
    renderOwner()
    const dialog = await openEdit()
    fireEvent.change(within(dialog).getByRole('textbox', { name: /friends.groupName/ }), { target: { value: 'Otro' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'groups.sala.save' }))
    await waitFor(() => expect(dialog.textContent).toContain('groups.sala.editError'))
    expect((within(dialog).getByRole('textbox', { name: /friends.groupName/ }) as HTMLInputElement).value).toBe('Otro')
    // Con el diálogo abierto, lo de fuera no está en el árbol accesible.
    expect(document.querySelector('h1')!.textContent).toBe('Club de cine')
  })

  it('eliminar: la confirmación nombra el grupo y dice lo que se borra; al eliminar, a /groups con aviso', async () => {
    client.deleteGroup.mockResolvedValue(undefined)
    renderOwner()
    fireEvent.click(deleteButton())
    const dialog = await screen.findByRole('alertdialog')
    expect(dialog.textContent).toContain('groups.sala.deleteConfirmTitle(Club de cine)')
    expect(dialog.textContent).toContain('groups.sala.deleteConfirmBody')
    fireEvent.click(within(dialog).getByRole('button', { name: 'groups.sala.deleteGroup' }))
    await waitFor(() => expect(router.push).toHaveBeenCalledWith('/groups'))
    expect(client.deleteGroup).toHaveBeenCalledWith('g1')
    expect(toast.show).toHaveBeenCalledWith({ message: 'groups.sala.deletedNamed(Club de cine)', type: 'success' })
  })

  it('eliminar: si falla, el error dentro del diálogo; si ya no existía (404), a /groups igual', async () => {
    client.deleteGroup.mockRejectedValueOnce(new Error('500')).mockRejectedValueOnce(new ApiError('not_found', 404))
    renderOwner()
    fireEvent.click(deleteButton())
    const dialog = await screen.findByRole('alertdialog')
    fireEvent.click(within(dialog).getByRole('button', { name: 'groups.sala.deleteGroup' }))
    await waitFor(() => expect(dialog.textContent).toContain('groups.sala.deleteError'))
    expect(router.push).not.toHaveBeenCalled()
    fireEvent.click(within(dialog).getByRole('button', { name: 'groups.sala.deleteGroup' }))
    await waitFor(() => expect(router.push).toHaveBeenCalledWith('/groups'))
  })

  it('eliminar: Cancelar cierra y devuelve el foco a «Eliminar grupo»', async () => {
    renderOwner()
    fireEvent.click(deleteButton())
    const dialog = await screen.findByRole('alertdialog')
    fireEvent.click(within(dialog).getByRole('button', { name: 'common.cancel' }))
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
    await waitFor(() => expect(document.activeElement).toBe(deleteButton()))
    expect(client.deleteGroup).not.toHaveBeenCalled()
  })
})
