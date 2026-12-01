// ============================================================
// KULTURA — «Unirse» / «Salir del grupo» (G0c)
// Acción explícita en el cuerpo, confirmación al salir, vuelta a /groups al
// salir de un privado, foco y anuncio al salir de uno público.
// ============================================================

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, act, waitFor } from '@testing-library/react'
import { NextIntlClientProvider } from 'next-intl'
import type { ReactNode } from 'react'
import es from '../../../../messages/es.json'
import { renderEs } from '../../moderation/intl'

const G1 = '11111111-1111-4111-8111-111111111111'

const { mockRefresh, mockPush, mockShow } = vi.hoisted(() => ({
  mockRefresh: vi.fn(),
  mockPush: vi.fn(),
  mockShow: vi.fn(),
}))

vi.mock('@/i18n/navigation', () => ({ useRouter: () => ({ refresh: mockRefresh, push: mockPush }) }))
vi.mock('@/components/ui/ToastProvider', () => ({ useToastContext: () => ({ show: mockShow }) }))

import { JoinGroupButton } from '@/app/[locale]/(app)/groups/[id]/JoinGroupButton'

function okFetch(joined: boolean, status = 200) {
  return vi.fn().mockResolvedValue({
    ok: true,
    status,
    headers: new Headers(),
    json: async () => ({ data: { joined } }),
  })
}

function errorFetch(status: number, code: string, message?: string) {
  return vi.fn().mockResolvedValue({
    ok: false,
    status,
    headers: new Headers(),
    json: async () => ({ error: { code, ...(message ? { message } : {}) } }),
  })
}

function sentBody(fetchMock: ReturnType<typeof vi.fn>) {
  const [url, init] = fetchMock.mock.calls[0]
  return { url, body: JSON.parse((init as RequestInit).body as string) }
}

beforeEach(() => {
  mockRefresh.mockReset()
  mockPush.mockReset()
  mockShow.mockReset()
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('JoinGroupButton', () => {
  it('el dueño no ve botón', () => {
    const { container } = renderEs(
      <JoinGroupButton groupId={G1} groupName="Club" isMember isOwner isPublic />
    )
    expect(container).toBeEmptyDOMElement()
  })

  it('«Unirse» manda action=join, anuncia y refresca', async () => {
    const fetchMock = okFetch(true, 201)
    vi.stubGlobal('fetch', fetchMock)
    renderEs(<JoinGroupButton groupId={G1} groupName="Club de cine" isMember={false} isOwner={false} isPublic />)

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Unirse' }))
    })

    const { url, body } = sentBody(fetchMock)
    expect(url).toBe(`/api/groups/${G1}/join`)
    expect(body).toEqual({ action: 'join' })
    expect(screen.getByRole('status')).toHaveTextContent('Te has unido a Club de cine.')
    expect(mockRefresh).toHaveBeenCalledTimes(1)
  })

  it('«Salir del grupo» pide confirmación y no llama a la API hasta confirmar', () => {
    const fetchMock = okFetch(false)
    vi.stubGlobal('fetch', fetchMock)
    renderEs(<JoinGroupButton groupId={G1} groupName="Club" isMember isOwner={false} isPublic />)

    fireEvent.click(screen.getByRole('button', { name: 'Salir del grupo' }))

    const confirm = screen.getByRole('group', { name: '¿Salir de Club?' })
    expect(confirm).toHaveAccessibleDescription(/puedes volver a unirte cuando quieras/)
    // El foco va a «Cancelar», la opción segura.
    expect(screen.getByRole('button', { name: 'Cancelar' })).toHaveFocus()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('en un privado, la confirmación avisa de que hará falta otra invitación', () => {
    renderEs(<JoinGroupButton groupId={G1} groupName="Club" isMember isOwner={false} isPublic={false} />)
    fireEvent.click(screen.getByRole('button', { name: 'Salir del grupo' }))
    expect(screen.getByRole('group', { name: '¿Salir de Club?' })).toHaveAccessibleDescription(
      /para volver necesitarás otra invitación/
    )
  })

  it('Cancelar cierra la confirmación y devuelve el foco al botón', async () => {
    renderEs(<JoinGroupButton groupId={G1} groupName="Club" isMember isOwner={false} isPublic />)
    fireEvent.click(screen.getByRole('button', { name: 'Salir del grupo' }))
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }))

    expect(screen.queryByRole('group')).not.toBeInTheDocument()
    await waitFor(() => expect(screen.getByRole('button', { name: 'Salir del grupo' })).toHaveFocus())
  })

  it('Escape también cancela', () => {
    renderEs(<JoinGroupButton groupId={G1} groupName="Club" isMember isOwner={false} isPublic />)
    fireEvent.click(screen.getByRole('button', { name: 'Salir del grupo' }))
    fireEvent.keyDown(screen.getByRole('group'), { key: 'Escape' })
    expect(screen.queryByRole('group')).not.toBeInTheDocument()
  })

  it('salir de un público: action=leave, anuncia, refresca y el foco vuelve al botón', async () => {
    const fetchMock = okFetch(false)
    vi.stubGlobal('fetch', fetchMock)
    renderEs(<JoinGroupButton groupId={G1} groupName="Club" isMember isOwner={false} isPublic />)

    fireEvent.click(screen.getByRole('button', { name: 'Salir del grupo' }))
    await act(async () => {
      fireEvent.click(within('¿Salir de Club?').getByRole('button', { name: 'Salir del grupo' }))
    })

    expect(sentBody(fetchMock).body).toEqual({ action: 'leave' })
    expect(screen.getByRole('status')).toHaveTextContent('Has salido de Club.')
    expect(mockRefresh).toHaveBeenCalledTimes(1)
    expect(mockPush).not.toHaveBeenCalled()
    await waitFor(() => expect(screen.getByRole('button', { name: 'Salir del grupo' })).toHaveFocus())
  })

  it('salir de un privado: vuelve a /groups con aviso (la página sería un 404)', async () => {
    vi.stubGlobal('fetch', okFetch(false))
    renderEs(<JoinGroupButton groupId={G1} groupName="Secreto" isMember isOwner={false} isPublic={false} />)

    fireEvent.click(screen.getByRole('button', { name: 'Salir del grupo' }))
    await act(async () => {
      fireEvent.click(within('¿Salir de Secreto?').getByRole('button', { name: 'Salir del grupo' }))
    })

    expect(mockPush).toHaveBeenCalledWith('/groups')
    expect(mockShow).toHaveBeenCalledWith({ message: 'Has salido de Secreto.', type: 'success' })
    expect(mockRefresh).not.toHaveBeenCalled()
  })

  it('salir de un privado que ya no se ve (404): se trata como salida hecha', async () => {
    vi.stubGlobal('fetch', errorFetch(404, 'not_found', 'Group not found'))
    renderEs(<JoinGroupButton groupId={G1} groupName="Secreto" isMember isOwner={false} isPublic={false} />)

    fireEvent.click(screen.getByRole('button', { name: 'Salir del grupo' }))
    await act(async () => {
      fireEvent.click(within('¿Salir de Secreto?').getByRole('button', { name: 'Salir del grupo' }))
    })

    expect(mockPush).toHaveBeenCalledWith('/groups')
  })

  it('si salir falla, el error sale dentro de la confirmación y se puede reintentar', async () => {
    vi.stubGlobal('fetch', errorFetch(500, 'internal'))
    renderEs(<JoinGroupButton groupId={G1} groupName="Club" isMember isOwner={false} isPublic />)

    fireEvent.click(screen.getByRole('button', { name: 'Salir del grupo' }))
    await act(async () => {
      fireEvent.click(within('¿Salir de Club?').getByRole('button', { name: 'Salir del grupo' }))
    })

    expect(screen.getByRole('alert')).toHaveTextContent('No hemos podido sacarte del grupo. Reintenta en un momento.')
    expect(within('¿Salir de Club?').getByRole('button', { name: 'Salir del grupo' })).toBeEnabled()
    expect(mockRefresh).not.toHaveBeenCalled()
    expect(mockPush).not.toHaveBeenCalled()
  })
})

// G0d: el `router.refresh()` de Next a veces trae la respuesta buena y no la
// pinta (CUJ de grupos). Se reintenta hasta que la página diga lo esperado.
describe('JoinGroupButton · reintento del refresco', () => {
  const wrapper = ({ children }: { children: ReactNode }) => (
    <NextIntlClientProvider locale="es" messages={es}>
      {children}
    </NextIntlClientProvider>
  )

  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('si la página no cambia tras unirse, refresca otra vez (como mucho 3)', async () => {
    vi.stubGlobal('fetch', okFetch(true, 201))
    render(<JoinGroupButton groupId={G1} groupName="Club" isMember={false} isOwner={false} isPublic />, { wrapper })

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Unirse' }))
    })
    expect(mockRefresh).toHaveBeenCalledTimes(1)

    await act(async () => {
      vi.advanceTimersByTime(1500)
    })
    expect(mockRefresh).toHaveBeenCalledTimes(2)

    await act(async () => {
      vi.advanceTimersByTime(10_000)
    })
    expect(mockRefresh).toHaveBeenCalledTimes(4)
  })

  it('cuando la página ya dice «miembro», no vuelve a refrescar', async () => {
    vi.stubGlobal('fetch', okFetch(true, 201))
    const { rerender } = render(
      <JoinGroupButton groupId={G1} groupName="Club" isMember={false} isOwner={false} isPublic />,
      { wrapper }
    )

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Unirse' }))
    })
    rerender(<JoinGroupButton groupId={G1} groupName="Club" isMember isOwner={false} isPublic />)

    await act(async () => {
      vi.advanceTimersByTime(10_000)
    })
    expect(mockRefresh).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('button', { name: 'Salir del grupo' })).toBeInTheDocument()
  })

  it('al salir de un público, reintenta hasta que la página diga «Unirse»', async () => {
    vi.stubGlobal('fetch', okFetch(false))
    const { rerender } = render(
      <JoinGroupButton groupId={G1} groupName="Club" isMember isOwner={false} isPublic />,
      { wrapper }
    )

    fireEvent.click(screen.getByRole('button', { name: 'Salir del grupo' }))
    await act(async () => {
      fireEvent.click(within('¿Salir de Club?').getByRole('button', { name: 'Salir del grupo' }))
    })
    expect(mockRefresh).toHaveBeenCalledTimes(1)

    await act(async () => {
      vi.advanceTimersByTime(1500)
    })
    expect(mockRefresh).toHaveBeenCalledTimes(2)

    rerender(<JoinGroupButton groupId={G1} groupName="Club" isMember={false} isOwner={false} isPublic />)
    await act(async () => {
      vi.advanceTimersByTime(10_000)
    })
    expect(mockRefresh).toHaveBeenCalledTimes(2)
    expect(screen.getByRole('button', { name: 'Unirse' })).toBeInTheDocument()
  })

  it('al desmontarse deja de reintentar', async () => {
    vi.stubGlobal('fetch', okFetch(true, 201))
    const { unmount } = render(
      <JoinGroupButton groupId={G1} groupName="Club" isMember={false} isOwner={false} isPublic />,
      { wrapper }
    )
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Unirse' }))
    })
    unmount()
    vi.advanceTimersByTime(10_000)
    expect(mockRefresh).toHaveBeenCalledTimes(1)
  })
})

function within(groupName: string) {
  const group = screen.getByRole('group', { name: groupName })
  return {
    getByRole: (role: string, opts: { name: string }) =>
      screen.getAllByRole(role, opts).find((el) => group.contains(el)) ??
      (() => {
        throw new Error(`No ${role} «${opts.name}» dentro de «${groupName}»`)
      })(),
  }
}
