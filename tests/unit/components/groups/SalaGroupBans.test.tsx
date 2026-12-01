// ============================================================
// KULTURA — «Vetados» de un grupo en «Sala» (fase 8.5 G6): `h2` con el
// número, la explicación, @nombre como único enlace, «Permitir volver a @x»
// con el foco a la siguiente fila (o la anterior, o el `h2`) y el anuncio;
// el error en un `alert`; vacío y fallo de lectura con «Reintentar».
// ============================================================

import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { describe, it, expect, vi, beforeEach } from 'vitest'

const client = vi.hoisted(() => ({ liftGroupBan: vi.fn() }))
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

import { ApiError } from '@/lib/api/client'
import { SalaGroupBans, type SalaGroupBan } from '@/components/groups/sala/SalaGroupBans'

const ban = (userId: string, username: string): SalaGroupBan => ({
  userId,
  username,
  avatarColor: '#123456',
  avatarInitials: username.slice(0, 2).toUpperCase(),
})
const BANS = [ban('u-ana', 'ana'), ban('u-bea', 'bea'), ban('u-carla', 'carla')]

const rows = () => [...document.querySelectorAll('[data-sala-ban]')].map((r) => r.getAttribute('data-sala-ban'))
const unban = (u: string) => screen.getByRole('button', { name: `groups.sala.unbanNamed(@${u})` })
const status = () => document.querySelector('[data-sala-bans-status]')!.textContent

beforeEach(() => {
  client.liftGroupBan.mockReset()
  router.refresh.mockReset()
})

describe('SalaGroupBans (G6)', () => {
  it('`h2` con el número, la explicación y una lista con @nombre como único enlace', () => {
    render(<SalaGroupBans groupId="g1" initialBans={BANS} />)
    const section = screen.getByRole('region', { name: 'groups.sala.bansTitle 3' })
    expect(section.getAttribute('aria-describedby')).toBeTruthy()
    expect(within(section).getByText('groups.sala.bansHint')).toBeTruthy()
    const list = within(section).getByRole('list', { name: 'groups.sala.bansTitle 3' })
    expect(list.tagName).toBe('UL')
    expect(rows()).toEqual(['u-ana', 'u-bea', 'u-carla'])
    const first = list.querySelector('[data-sala-ban="u-ana"]') as HTMLElement
    expect(within(first).getAllByRole('link').map((a) => a.getAttribute('href'))).toEqual(['/profile/ana'])
    expect(within(first).getByRole('button').textContent).toContain('groups.sala.unban')
  })

  it('permitir volver: la fila se va, el foco a la siguiente, luego a la anterior y al final al `h2`; se anuncia', async () => {
    client.liftGroupBan.mockResolvedValue(undefined)
    render(<SalaGroupBans groupId="g1" initialBans={BANS} />)
    fireEvent.click(unban('bea'))
    await waitFor(() => expect(rows()).toEqual(['u-ana', 'u-carla']))
    expect(client.liftGroupBan).toHaveBeenCalledWith('g1', 'u-bea')
    await waitFor(() => expect(document.activeElement).toBe(unban('carla')))
    expect(status()).toBe('groups.sala.unbannedNamed(@bea)')
    expect(document.querySelector('[data-sala-bans-count]')!.textContent).toBe('2')

    fireEvent.click(unban('carla'))
    await waitFor(() => expect(document.activeElement).toBe(unban('ana')))
    fireEvent.click(unban('ana'))
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('heading', { level: 2 })))
    expect(screen.getByText('groups.sala.bansEmpty')).toBeTruthy()
    expect(screen.queryByRole('list')).toBeNull()
  })

  it('si falla, el error en un `alert`, la fila se queda y el foco en su botón; un 404 la quita igual', async () => {
    client.liftGroupBan.mockRejectedValueOnce(new Error('500')).mockRejectedValueOnce(new ApiError('not_found', 404))
    render(<SalaGroupBans groupId="g1" initialBans={BANS} />)
    unban('ana').focus()
    fireEvent.click(unban('ana'))
    await waitFor(() => expect(screen.getByRole('alert').textContent).toBe('groups.sala.unbanError'))
    expect(rows()).toEqual(['u-ana', 'u-bea', 'u-carla'])
    expect(document.activeElement).toBe(unban('ana'))
    fireEvent.click(unban('ana'))
    await waitFor(() => expect(rows()).toEqual(['u-bea', 'u-carla']))
    expect(screen.getByRole('alert').textContent).toBe('')
  })

  it('sin vetos lo dice; si no se pudieron leer, el aviso con «Reintentar» que refresca', () => {
    const { unmount } = render(<SalaGroupBans groupId="g1" initialBans={[]} />)
    expect(screen.getByText('groups.sala.bansEmpty')).toBeTruthy()
    unmount()
    render(<SalaGroupBans groupId="g1" initialBans={null} />)
    expect(screen.getByText('groups.sala.bansError')).toBeTruthy()
    expect(document.querySelector('[data-sala-bans-count]')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'errors.tryAgain' }))
    expect(router.refresh).toHaveBeenCalled()
  })

  it('cuando la página vuelve con un veto nuevo (tras expulsar), sale', () => {
    const { rerender } = render(<SalaGroupBans groupId="g1" initialBans={[BANS[0]]} />)
    rerender(<SalaGroupBans groupId="g1" initialBans={[BANS[1], BANS[0]]} />)
    expect(rows()).toEqual(['u-bea', 'u-ana'])
  })
})
