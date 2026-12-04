// ============================================================
// KULTURA — NotificationsList unit tests (E45-d.2)
// Cubre el branch group_invite: render del texto + iconos,
// y los botones Aceptar (PATCH) / Rechazar (DELETE).
// G0a: pendiente no es «no leído»; resultado y errores a la vista y anunciados.
// ============================================================

import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { describe, it, expect, vi, beforeEach } from 'vitest'

// ── Mocks ─────────────────────────────────────────────────────────────────────

vi.mock('next-intl', () => ({
  useTranslations: () => (key: string) => key,
  useLocale: () => 'es',
}))

const mockRefresh = vi.fn()
vi.mock('@/i18n/navigation', () => ({
  Link: ({ children, href, className }: { children: React.ReactNode; href: string; className?: string }) => (
    <a href={href} className={className}>{children}</a>
  ),
  useRouter: () => ({ refresh: mockRefresh }),
}))

import { NotificationsList } from '@/app/[locale]/(app)/notifications/NotificationsList'
import type { AppNotification } from '@/lib/social/notifications'

function groupInvite(overrides: Partial<AppNotification> = {}): AppNotification {
  return {
    id: 'n1',
    type: 'group_invite',
    payload: {
      groupId: 'g1',
      groupName: 'Cinéfilos',
      invitationId: 'inv1',
      fromUserId: 'u2',
      fromUsername: 'ada',
    },
    readAt: null,
    createdAt: '2026-06-04T10:00:00Z',
    ...overrides,
  }
}

// ── Tests ─────────────────────────────────────────────────────────────────────

const PENDING = { pendingIds: ['inv1'], readableGroupIds: ['g1'] }

function apiError(status: number, code: string, message?: string) {
  return vi.fn().mockResolvedValue({
    ok: false,
    status,
    headers: new Headers(),
    json: async () => ({ error: { code, message } }),
  })
}

describe('NotificationsList — group_invite', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    global.fetch = vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({ data: null }) })
  })

  it('renderiza texto de invitación con username y nombre del grupo', () => {
    render(<NotificationsList notifications={[groupInvite()]} groupInvites={PENDING} />)
    expect(screen.getByText('ada')).toBeInTheDocument()
    expect(screen.getByText('groupInvite')).toBeInTheDocument()
    expect(screen.getByText('Cinéfilos')).toBeInTheDocument()
  })

  it('muestra botones Aceptar y Rechazar para invitación pendiente', () => {
    render(<NotificationsList notifications={[groupInvite()]} groupInvites={PENDING} />)
    expect(screen.getByText('accept')).toBeInTheDocument()
    expect(screen.getByText('reject')).toBeInTheDocument()
  })

  // G0a: abrir Avisos lo marca todo como leído; antes, a la segunda visita,
  // los botones desaparecían y la invitación quedaba pendiente para siempre.
  it('muestra los botones aunque el aviso ya esté leído si la invitación sigue pendiente', () => {
    render(
      <NotificationsList
        notifications={[groupInvite({ readAt: '2026-06-04T11:00:00Z' })]}
        groupInvites={PENDING}
      />
    )
    expect(screen.getByRole('button', { name: 'acceptInvite' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'rejectInvite' })).toBeInTheDocument()
  })

  it('no muestra botones si la invitación ya no está pendiente (aunque el aviso no esté leído)', () => {
    render(
      <NotificationsList
        notifications={[groupInvite()]}
        groupInvites={{ pendingIds: [], readableGroupIds: ['g1'] }}
      />
    )
    expect(screen.queryByText('accept')).not.toBeInTheDocument()
    expect(screen.queryByText('reject')).not.toBeInTheDocument()
  })

  it('sin saber si sigue pendiente (pendingIds null), los botones salen', () => {
    render(
      <NotificationsList
        notifications={[groupInvite({ readAt: '2026-06-04T11:00:00Z' })]}
        groupInvites={{ pendingIds: null, readableGroupIds: [] }}
      />
    )
    expect(screen.getByText('accept')).toBeInTheDocument()
  })

  // G0a (B7): un grupo privado no se puede abrir antes de aceptar.
  it('el nombre de un grupo que no se puede abrir va como texto, sin enlace', () => {
    render(
      <NotificationsList
        notifications={[groupInvite()]}
        groupInvites={{ pendingIds: ['inv1'], readableGroupIds: [] }}
      />
    )
    expect(screen.queryByRole('link', { name: 'Cinéfilos' })).toBeNull()
    expect(screen.getByText(/Cinéfilos/)).toBeInTheDocument()
  })

  it('el nombre de un grupo que se puede abrir enlaza al grupo', () => {
    render(<NotificationsList notifications={[groupInvite()]} groupInvites={PENDING} />)
    expect(screen.getByText('Cinéfilos').closest('a')).toHaveAttribute('href', '/groups/g1')
  })

  // ACC-12/MOV-4: eran `px-3 py-1 text-xs` (~24 px) y se llamaban solo «Aceptar».
  it('Aceptar y Rechazar miden 44 px y su nombre incluye el grupo', () => {
    render(<NotificationsList notifications={[groupInvite()]} groupInvites={PENDING} />)
    const accept = screen.getByText('accept').closest('button')!
    const reject = screen.getByText('reject').closest('button')!
    expect(accept).toHaveAttribute('aria-label', 'acceptInvite')
    expect(reject).toHaveAttribute('aria-label', 'rejectInvite')
    // Aceptar es KButton lg (h-11); Rechazar sigue a mano (min-h-11).
    expect(accept.className.split(' ')).toContain('h-11')
    expect(reject.className).toContain('min-h-11')
  })

  // Revisión: el `py-3.5` en línea solapaba la zona táctil con las líneas vecinas.
  it('los enlaces de la frase son inline-flex de 44×44, sin relleno en línea', () => {
    render(<NotificationsList notifications={[groupInvite()]} groupInvites={PENDING} />)
    for (const name of ['ada', 'Cinéfilos']) {
      const a = screen.getByText(name).closest('a')!
      expect(a.className).toMatch(/inline-flex/)
      expect(a.className).toContain('min-h-11')
      expect(a.className).toContain('min-w-11')
      expect(a.className).not.toMatch(/py-3\.5/)
    }
  })

  it('Aceptar hace PATCH, refresca y lo dice con el foco en el texto', async () => {
    render(<NotificationsList notifications={[groupInvite()]} groupInvites={PENDING} />)
    mockRefresh.mockClear() // el de abrir con avisos sin leer (Av0a)
    fireEvent.click(screen.getByText('accept'))
    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledWith(
        '/api/groups/invitations/inv1',
        expect.objectContaining({ method: 'PATCH' })
      )
    })
    expect(mockRefresh).toHaveBeenCalled()
    const status = await screen.findByRole('status')
    expect(status).toHaveTextContent('inviteAcceptedNamed')
    await waitFor(() => expect(status).toHaveFocus())
    expect(screen.queryByText('accept')).not.toBeInTheDocument()
  })

  it('el resultado sigue a la vista cuando el refresco dice que ya no está pendiente', async () => {
    const { rerender } = render(<NotificationsList notifications={[groupInvite()]} groupInvites={PENDING} />)
    fireEvent.click(screen.getByText('accept'))
    await screen.findByRole('status')
    rerender(
      <NotificationsList
        notifications={[groupInvite({ readAt: '2026-06-04T11:00:00Z' })]}
        groupInvites={{ pendingIds: [], readableGroupIds: ['g1'] }}
      />
    )
    expect(screen.getByRole('status')).toHaveTextContent('inviteAcceptedNamed')
  })

  it('Rechazar hace DELETE, refresca y lo dice', async () => {
    render(<NotificationsList notifications={[groupInvite()]} groupInvites={PENDING} />)
    mockRefresh.mockClear() // el de abrir con avisos sin leer (Av0a)
    fireEvent.click(screen.getByText('reject'))
    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledWith(
        '/api/groups/invitations/inv1',
        expect.objectContaining({ method: 'DELETE' })
      )
    })
    expect(mockRefresh).toHaveBeenCalled()
    expect(await screen.findByRole('status')).toHaveTextContent('inviteRejectedNamed')
  })

  it('ya respondida (409): lo anuncia, quita los botones y lleva el foco al aviso', async () => {
    global.fetch = apiError(409, 'conflict', 'invitation_resolved')
    render(<NotificationsList notifications={[groupInvite()]} groupInvites={PENDING} />)
    mockRefresh.mockClear() // el de abrir con avisos sin leer (Av0a)
    fireEvent.click(screen.getByText('accept'))
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('inviteResolved')
    await waitFor(() => expect(alert).toHaveFocus())
    expect(screen.queryByText('accept')).not.toBeInTheDocument()
    expect(mockRefresh).not.toHaveBeenCalled()
  })

  it('ya no existe (404): lo anuncia', async () => {
    global.fetch = apiError(404, 'not_found', 'Invitation not found')
    render(<NotificationsList notifications={[groupInvite()]} groupInvites={PENDING} />)
    mockRefresh.mockClear() // el de abrir con avisos sin leer (Av0a)
    fireEvent.click(screen.getByText('reject'))
    expect(await screen.findByRole('alert')).toHaveTextContent('inviteGone')
  })

  it('un fallo que se puede reintentar deja los botones y lo anuncia', async () => {
    global.fetch = apiError(500, 'internal')
    render(<NotificationsList notifications={[groupInvite()]} groupInvites={PENDING} />)
    mockRefresh.mockClear() // el de abrir con avisos sin leer (Av0a)
    fireEvent.click(screen.getByText('accept'))
    expect(await screen.findByRole('alert')).toHaveTextContent('inviteActionError')
    expect(screen.getByText('accept').closest('button')).not.toBeDisabled()
    expect(mockRefresh).not.toHaveBeenCalled()
  })
})

// Artboard de Notificaciones: filas sueltas; la NO leída lleva fondo de
// superficie y punto pink, la leída va transparente y sin punto.
describe('NotificationsList — leída vs no leída (artboard)', () => {
  it('la no leída lleva superficie y el aviso "unread"; la leída, ni una cosa ni otra', () => {
    render(
      <NotificationsList
        notifications={[
          groupInvite({ id: 'n-unread' }),
          groupInvite({ id: 'n-read', readAt: '2026-01-02T00:00:00Z' }),
        ]}
      />
    )
    const rows = screen.getAllByRole('listitem')
    expect(rows).toHaveLength(2)
    expect(rows[0].className).toContain('bg-surface-default')
    expect(rows[0].textContent).toContain('unread')
    expect(rows[1].className).toContain('bg-transparent')
    expect(rows[1].textContent).not.toContain('unread')
  })
})

// Fase 8.5 Av0a: la campana del layout no se repintaba al abrir Avisos. Con
// algo sin leer, la lista pide un `refresh` una vez; lo que estaba sin leer
// sigue marcado aunque el refresco lo traiga ya leído.
describe('NotificationsList — campana al día (Av0a)', () => {
  beforeEach(() => vi.clearAllMocks())

  it('con avisos sin leer, pide un refresh al abrir y solo uno', () => {
    const { rerender } = render(<NotificationsList notifications={[groupInvite()]} groupInvites={PENDING} />)
    expect(mockRefresh).toHaveBeenCalledTimes(1)
    rerender(
      <NotificationsList notifications={[groupInvite({ readAt: '2026-06-04T11:00:00Z' })]} groupInvites={PENDING} />
    )
    expect(mockRefresh).toHaveBeenCalledTimes(1)
  })

  it('sin nada sin leer (o sin avisos), no refresca', () => {
    const { rerender } = render(
      <NotificationsList notifications={[groupInvite({ readAt: '2026-06-04T11:00:00Z' })]} groupInvites={PENDING} />
    )
    rerender(<NotificationsList notifications={[]} />)
    expect(mockRefresh).not.toHaveBeenCalled()
  })

  it('lo que estaba sin leer al abrir sigue marcado tras el refresco', () => {
    const { rerender } = render(<NotificationsList notifications={[groupInvite()]} groupInvites={PENDING} />)
    rerender(
      <NotificationsList notifications={[groupInvite({ readAt: '2026-06-04T11:00:00Z' })]} groupInvites={PENDING} />
    )
    const row = screen.getByRole('listitem')
    expect(row.className).toContain('bg-surface-default')
    expect(row.textContent).toContain('unread')
  })
})

describe('NotificationsList — invite_accepted (saneamiento 3.4)', () => {
  it('dice quién entró con tu invitación y enlaza a su perfil', () => {
    render(
      <NotificationsList
        notifications={[
          {
            id: 'n9',
            type: 'invite_accepted',
            payload: { userId: 'u9', fromUsername: 'bea' },
            readAt: null,
            createdAt: '2026-06-04T10:00:00Z',
          },
        ]}
      />
    )
    expect(screen.getByText('bea').closest('a')).toHaveAttribute('href', '/profile/bea')
    expect(screen.getByText(/joinedWithInvite/)).toBeInTheDocument()
  })
})

describe('NotificationsList — a 320 px y fechas (Av0d)', () => {
  const recommendation: AppNotification = {
    id: 'r1',
    type: 'recommendation',
    payload: {
      fromUserId: 'u2',
      fromUsername: 'ada',
      mediaId: 'movie_603',
      mediaTitle: 'Matrix',
      message: 'Un mensaje largo que antes se cortaba con puntos suspensivos a 320 px',
    },
    readAt: null,
    createdAt: '2026-06-04T10:00:00Z',
  }

  it('el mensaje de la recomendación sale entero (A10) y las frases parten palabras largas', () => {
    render(<NotificationsList notifications={[recommendation]} />)
    const msg = screen.getByText(/Un mensaje largo/)
    expect(msg.className).not.toContain('truncate')
    expect(msg.className).toContain('[overflow-wrap:anywhere]')
    expect(screen.getByText('recommendedYou', { exact: false }).closest('p')!.className).toContain('[overflow-wrap:anywhere]')
  })

  it('la fecha va en <time> con la fecha exacta en dateTime', () => {
    const { container } = render(<NotificationsList notifications={[recommendation]} />)
    const time = container.querySelector('time')
    expect(time).not.toBeNull()
    expect(time).toHaveAttribute('dateTime', '2026-06-04T10:00:00Z')
    expect(time!.textContent).not.toBe('')
  })
})
