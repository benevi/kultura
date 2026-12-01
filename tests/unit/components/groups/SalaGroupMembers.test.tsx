// ============================================================
// KULTURA — «Miembros» de un grupo en «Sala» (fase 8.5 G5): el número de la
// base (B6), @nombre como único enlace y «Propietario» en texto (B18),
// «Ver todos» con el foco al primero nuevo, a quien no es miembro solo el
// número (Q5) y «Expulsar a @x» confirmado con el foco al `h2` (B12).
// ============================================================

import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import type { GroupMemberSummary } from '@/lib/groups/client'

const client = vi.hoisted(() => ({ fetchGroupMembers: vi.fn(), removeGroupMember: vi.fn() }))
const router = vi.hoisted(() => ({ refresh: vi.fn() }))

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
}))
vi.mock('@/lib/groups/client', () => client)

import { SalaGroupMembers, type SalaGroupMembersProps } from '@/components/groups/sala/SalaGroupMembers'

function m(userId: string, username: string, role: 'owner' | 'member' = 'member'): GroupMemberSummary {
  return { userId, username, avatarColor: '#123456', avatarInitials: username.slice(0, 2).toUpperCase(), role }
}

const MEMBERS = [m('u-lucia', 'lucia', 'owner'), m('u-ana', 'ana'), m('u-bea', 'bea')]

function renderMembers(props: Partial<SalaGroupMembersProps> = {}) {
  return render(
    <SalaGroupMembers groupId="g1" initialMembers={MEMBERS} memberCount={35} nextOffset={null} isMember isOwner={false} {...props} />
  )
}

const rows = () => [...document.querySelectorAll('[data-sala-member]')].map((r) => r.getAttribute('data-sala-member'))
const status = () => document.querySelector('[data-sala-members-status]')!.textContent

beforeEach(() => {
  client.fetchGroupMembers.mockReset()
  client.removeGroupMember.mockReset()
  router.refresh.mockReset()
})

describe('SalaGroupMembers (G5)', () => {
  it('`h2` con el número de la base aparte; lista de personas con @nombre como único enlace y «Propietario» en texto', () => {
    renderMembers()
    const h2 = screen.getByRole('heading', { level: 2 })
    expect(h2.textContent).toBe('groups.members 35')
    expect(document.querySelector('[data-sala-members-count]')!.className).toContain('text-sala-ink-secondary')
    const list = screen.getByRole('list', { name: 'groups.members 35' })
    expect(list.tagName).toBe('UL')
    expect(rows()).toEqual(['u-lucia', 'u-ana', 'u-bea'])
    const owner = list.querySelector('[data-sala-member="u-lucia"]') as HTMLElement
    expect(within(owner).getAllByRole('link').map((a) => a.getAttribute('href'))).toEqual(['/profile/lucia'])
    expect(within(owner).getByText('groups.sala.owner')).toBeTruthy()
    expect(owner.querySelector('[aria-hidden="true"]')).toBeTruthy()
    expect(screen.queryByRole('button', { name: /removeMember/ })).toBeNull()
    expect(screen.queryByRole('button', { name: 'groups.sala.membersAll' })).toBeNull()
  })

  it('quien no es miembro solo ve el número (Q5)', () => {
    renderMembers({ isMember: false, initialMembers: [], nextOffset: 20 })
    expect(screen.getByText('groups.sala.membersHidden')).toBeTruthy()
    expect(screen.queryByRole('list')).toBeNull()
    expect(screen.queryByRole('button', { name: 'groups.sala.membersAll' })).toBeNull()
  })

  it('«Ver todos» trae el resto por páginas, lleva el foco al primero nuevo y lo anuncia', async () => {
    client.fetchGroupMembers
      .mockResolvedValueOnce({ members: [m('u-c', 'carla'), m('u-ana', 'ana')], nextOffset: 120 })
      .mockResolvedValueOnce({ members: [m('u-d', 'dani')], nextOffset: null })
    renderMembers({ nextOffset: 20 })
    fireEvent.click(screen.getByRole('button', { name: 'groups.sala.membersAll' }))
    await waitFor(() => expect(rows()).toEqual(['u-lucia', 'u-ana', 'u-bea', 'u-c', 'u-d']))
    expect(client.fetchGroupMembers.mock.calls).toEqual([
      ['g1', 20, 100],
      ['g1', 120, 100],
    ])
    await waitFor(() => expect(document.activeElement?.textContent).toBe('@carla'))
    expect(status()).toBe('groups.sala.membersLoaded(2)')
    expect(screen.queryByRole('button', { name: 'groups.sala.membersAll' })).toBeNull()
  })

  it('si «Ver todos» falla, el error en un `alert`, lo que llegó se queda y el botón sigue', async () => {
    client.fetchGroupMembers.mockResolvedValueOnce({ members: [m('u-c', 'carla')], nextOffset: 120 }).mockRejectedValueOnce(new Error('500'))
    renderMembers({ nextOffset: 20 })
    fireEvent.click(screen.getByRole('button', { name: 'groups.sala.membersAll' }))
    await waitFor(() => expect(screen.getAllByRole('alert').some((a) => a.textContent === 'groups.sala.membersError')).toBe(true))
    expect(rows()).toContain('u-c')
    expect(screen.getByRole('button', { name: 'groups.sala.membersAll' })).toBeTruthy()
  })

  it('el dueño expulsa con confirmación: la fila se va, el número baja, el foco al `h2` y se anuncia', async () => {
    client.removeGroupMember.mockResolvedValue(undefined)
    renderMembers({ isOwner: true })
    expect(screen.queryByRole('button', { name: 'moderation.removeMemberNamed(@lucia)' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'moderation.removeMemberNamed(@ana)' }))
    const dialog = await screen.findByRole('alertdialog')
    expect(dialog.textContent).toContain('moderation.removeMemberConfirmTitle(@ana)')
    expect(dialog.textContent).toContain('moderation.removeMemberConfirmBody')
    fireEvent.click(within(dialog).getByRole('button', { name: 'moderation.removeMember' }))
    await waitFor(() => expect(rows()).toEqual(['u-lucia', 'u-bea']))
    expect(client.removeGroupMember).toHaveBeenCalledWith('g1', 'u-ana')
    expect(screen.getByRole('heading', { level: 2 }).textContent).toBe('groups.members 34')
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('heading', { level: 2 })))
    expect(status()).toBe('moderation.memberRemoved(@ana)')
    expect(router.refresh).toHaveBeenCalled()
  })

  it('si expulsar falla, el error dentro del diálogo y la fila se queda', async () => {
    client.removeGroupMember.mockRejectedValue(new Error('500'))
    renderMembers({ isOwner: true })
    fireEvent.click(screen.getByRole('button', { name: 'moderation.removeMemberNamed(@bea)' }))
    const dialog = await screen.findByRole('alertdialog')
    fireEvent.click(within(dialog).getByRole('button', { name: 'moderation.removeMember' }))
    await waitFor(() => expect(within(dialog).getByText('moderation.removeMemberError')).toBeTruthy())
    expect(rows()).toEqual(['u-lucia', 'u-ana', 'u-bea'])
  })
})
