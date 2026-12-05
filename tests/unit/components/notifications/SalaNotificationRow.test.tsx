// ============================================================
// KULTURA — Una fila de Avisos en «Sala» (fase 8.5 Av2)
// Persona y objeto, `<time dateTime>`, «Nuevo» sin color, mensaje entero,
// `lang`; invitaciones con `aria-disabled`, resultado leído una vez (foco,
// sin `role`), error con el foco en el botón y «Ya respondida».
// ============================================================

import { act, fireEvent, render, screen } from '@testing-library/react'
import { describe, it, expect, vi, beforeEach } from 'vitest'

const SLOT = '\u{E000}'
vi.mock('next-intl', () => ({
  // Con el hueco se devuelve en su sitio, como haría la traducción.
  useTranslations: (ns?: string) => (key: string, values?: Record<string, unknown>) =>
    values && Object.values(values).includes(SLOT)
      ? key === 'sala.quote'
        ? `«${SLOT}»`
        : `${ns}.${key}: ${SLOT}`
      : `${ns}.${key}${values ? `(${Object.values(values).join(',')})` : ''}`,
  useLocale: () => 'es',
}))
const refresh = vi.fn()
vi.mock('@/i18n/navigation', () => ({
  Link: ({ children, href, ...rest }: { children: React.ReactNode; href: string }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
  useRouter: () => ({ refresh }),
}))
const respond = vi.fn()
vi.mock('@/lib/groups/client', () => ({ respondToGroupInvitation: (...a: unknown[]) => respond(...a) }))

import { SalaNotificationRow } from '@/components/notifications/sala/SalaNotificationRow'
import { ApiError } from '@/lib/api/client'
import type { AppNotification, GroupInviteState } from '@/lib/social/notifications'

const NOW = '2026-12-14T20:00:00Z'
const rec: AppNotification = {
  id: 'r1',
  type: 'recommendation',
  payload: { fromUsername: 'lucia_lee', mediaId: 'anime_52991', mediaTitle: '葬送のフリーレン', message: 'Una frase muy larga que no se corta' },
  readAt: null,
  createdAt: '2026-12-14T15:05:00Z',
  person: { username: 'lucia_lee', avatarInitials: 'LL', avatarColor: null, avatarIcon: null },
  poster: null,
}
const invite: AppNotification = {
  id: 'g1',
  type: 'group_invite',
  payload: { fromUsername: 'ana', groupId: 'grp', groupName: 'シネマ', invitationId: 'inv' },
  readAt: null,
  createdAt: '2026-12-14T15:05:00Z',
}
const open: GroupInviteState = { pendingIds: ['inv'], readableGroupIds: [] }

function renderRow(notif: AppNotification, props: Partial<Parameters<typeof SalaNotificationRow>[0]> = {}) {
  return render(
    <ul>
      <SalaNotificationRow notif={notif} unread={false} now={NOW} dayInHeading {...props} />
    </ul>
  )
}

beforeEach(() => {
  respond.mockReset()
  refresh.mockReset()
})

describe('SalaNotificationRow', () => {
  it('persona y verbo, `<time dateTime>` con la fecha entera, objeto con `lang` y mensaje entero', () => {
    const { container } = renderRow(rec)
    expect(screen.getByRole('link', { name: '@lucia_lee' })).toHaveAttribute('href', '/profile/lucia_lee')
    expect(screen.getByText(/notifications\.recommendedYou/)).toBeInTheDocument()
    const time = container.querySelector('time')!
    expect(time).toHaveAttribute('datetime', '2026-12-14T15:05:00Z')
    expect(time).toHaveAttribute('title', 'lunes, 14 de diciembre de 2026, 16:05')
    expect(time).toHaveTextContent('16:05')
    const work = screen.getByRole('link', { name: '葬送のフリーレン' })
    expect(work).toHaveAttribute('href', '/media/anime/52991')
    expect(work).toHaveAttribute('lang', 'ja')
    const message = screen.getByText('Una frase muy larga que no se corta')
    expect(message.className).not.toMatch(/truncate|line-clamp/)
    expect(message.parentElement).toHaveTextContent('«Una frase muy larga que no se corta»')
  })

  it('sin leer: «Nuevo» al principio de lo que se lee y la barra; leído, ninguno', () => {
    const { container, unmount } = renderRow(rec, { unread: true })
    const li = container.querySelector('li')!
    expect(li).toHaveAttribute('data-unread')
    expect(li.className).toMatch(/before:bg-sala-ink/)
    expect(li.querySelector('p')!.textContent!.startsWith('notifications.sala.new.')).toBe(true)
    unmount()
    const read = renderRow(rec).container.querySelector('li')!
    expect(read).not.toHaveAttribute('data-unread')
    expect(read.textContent).not.toContain('notifications.sala.new')
  })

  it('un tipo que no se conoce no pinta nada (A21)', () => {
    const { container } = renderRow({ ...rec, type: 'friend_request' } as unknown as AppNotification)
    expect(container.querySelector('li')).toBeNull()
  })

  it('invitación: nombres con el grupo; guardando, los dos con aria-disabled y el foco se queda', async () => {
    let finish!: () => void
    respond.mockReturnValue(new Promise<void>((ok) => (finish = ok)))
    renderRow(invite, { groupInvites: open })
    const accept = screen.getByRole('button', { name: 'notifications.acceptInvite(シネマ)' })
    const reject = screen.getByRole('button', { name: 'notifications.rejectInvite(シネマ)' })
    // La región del error ya está antes de fallar, vacía.
    expect(screen.getByRole('alert')).toBeEmptyDOMElement()
    accept.focus()
    fireEvent.click(accept)
    expect(accept).toHaveAttribute('aria-disabled', 'true')
    expect(reject).toHaveAttribute('aria-disabled', 'true')
    expect(accept).not.toBeDisabled()
    expect(document.activeElement).toBe(accept)
    // Pulsar otra vez mientras guarda no manda nada más.
    fireEvent.click(reject)
    expect(respond).toHaveBeenCalledTimes(1)
    await act(async () => finish())
    // El resultado recibe el foco y no lleva `role`: se lee una vez.
    const outcome = document.querySelector('[data-sala-invite-outcome="accepted"]') as HTMLElement
    expect(document.activeElement).toBe(outcome)
    expect(outcome.querySelector('[role]')).toBeNull()
    expect(outcome).toHaveTextContent('notifications.inviteAcceptedNamed: シネマ')
    expect(refresh).toHaveBeenCalledTimes(1)
  })

  it('un 500: aviso de error, los botones siguen y el foco en el que se pulsó', async () => {
    respond.mockRejectedValue(new ApiError('internal', 500))
    renderRow(invite, { groupInvites: open })
    const accept = screen.getByRole('button', { name: /acceptInvite/ })
    accept.focus()
    await act(async () => fireEvent.click(accept))
    expect(screen.getByRole('alert')).toHaveTextContent('notifications.inviteActionError')
    expect(document.activeElement).toBe(accept)
    expect(accept).not.toHaveAttribute('aria-disabled')
  })

  it('ya respondida en otra pestaña: lo dice con el foco y sin botones', async () => {
    respond.mockRejectedValue(new ApiError('conflict', 409))
    renderRow(invite, { groupInvites: open })
    await act(async () => fireEvent.click(screen.getByRole('button', { name: /acceptInvite/ })))
    expect(document.activeElement).toHaveAttribute('data-sala-invite-outcome', 'resolved')
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('respondida antes: «Ya respondida» y «Abrir {grupo}» si se puede abrir (A20)', () => {
    renderRow(invite, { groupInvites: { pendingIds: [], readableGroupIds: ['grp'] } })
    expect(screen.queryByRole('button')).toBeNull()
    expect(screen.getByText('notifications.sala.answered')).toBeInTheDocument()
    const openGroup = screen.getByRole('link', { name: 'notifications.sala.openGroup: シネマ' })
    expect(openGroup).toHaveAttribute('href', '/groups/grp')
    renderRow(invite, { groupInvites: { pendingIds: [], readableGroupIds: [] } })
    expect(screen.getAllByText('notifications.sala.answered')).toHaveLength(2)
    expect(screen.getAllByRole('link', { name: /openGroup/ })).toHaveLength(1)
  })
})
