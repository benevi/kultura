// ============================================================
// KULTURA — Descubrir grupos en «Sala» (fase 8.5 G2): búsqueda con etiqueta,
// filtros como radios, cancelar la búsqueda vieja (B9), estado en `status`,
// error con «Reintentar» (B8), «Cargar más» con foco al primero nuevo y la
// nota «ya eres miembro» fuera del nombre del enlace.
// ============================================================

import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import type { DiscoverGroupCard, DiscoverQuery } from '@/lib/groups/client'

const client = vi.hoisted(() => ({ discoverGroups: vi.fn() }))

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
  }
})
vi.mock('next-intl', () => ({
  useTranslations: (ns?: string) => (key: string, v?: Record<string, unknown>) =>
    `${ns}.${key}${v ? `(${Object.values(v).join('|')})` : ''}`,
  useLocale: () => 'es',
}))
vi.mock('@/lib/groups/client', () => client)
vi.mock('@/lib/logger', () => ({ createLogger: () => ({ error: vi.fn(), warn: vi.fn(), info: vi.fn() }) }))

import { ApiError } from '@/lib/api/client'
import { SalaDiscoverGroups } from '@/components/groups/sala/SalaDiscoverGroups'

function card(i: number, over: Partial<DiscoverGroupCard> = {}): DiscoverGroupCard {
  return {
    id: `g${i}`,
    ownerId: 'o',
    name: `Grupo ${i}`,
    description: null,
    coverColor: '#123456',
    icon: null,
    createdAt: '2026-01-01T00:00:00Z',
    memberCount: i,
    isMember: false,
    ...over,
  }
}

function deferred<T>() {
  let resolve!: (v: T) => void
  let reject!: (e: unknown) => void
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

function renderDiscover() {
  return render(
    <section aria-labelledby="h">
      <h2 id="h">Descubrir grupos</h2>
      <SalaDiscoverGroups headingId="h" />
    </section>
  )
}

const status = () => document.querySelector<HTMLElement>('[data-sala-discover-status]')!
const lastQuery = (): DiscoverQuery => client.discoverGroups.mock.calls.at(-1)![0]
const lastSignal = (): AbortSignal => client.discoverGroups.mock.calls.at(-1)![1].signal

beforeEach(() => {
  client.discoverGroups.mockReset()
})

describe('SalaDiscoverGroups (G2)', () => {
  it('búsqueda con etiqueta dentro de `search`; la primera carga dice «Buscando…» y luego cuántos', async () => {
    const first = deferred<DiscoverGroupCard[]>()
    client.discoverGroups.mockReturnValueOnce(first.promise)
    renderDiscover()

    const search = screen.getByRole('search')
    expect(within(search).getByRole('searchbox', { name: 'groups.sala.searchLabel' })).toBeTruthy()
    expect(status().getAttribute('role')).toBe('status')
    expect(status().textContent).toBe('groups.sala.searching')
    await waitFor(() => expect(client.discoverGroups).toHaveBeenCalledTimes(1))
    expect(lastQuery()).toEqual({ q: undefined, scope: 'all', size: 'all', limit: 50, offset: 0 })

    await act(async () => first.resolve([card(4, { isMember: true, description: 'Leemos' }), card(1)]))
    expect(status().textContent).toBe('groups.sala.resultsCount(2)')
    const list = screen.getByRole('list', { name: 'Descubrir grupos' })
    expect(within(list).getAllByRole('listitem')).toHaveLength(2)
  })

  it('el nombre es el único enlace; miembros y «ya eres miembro» van fuera de él', async () => {
    client.discoverGroups.mockResolvedValueOnce([card(4, { isMember: true })])
    renderDiscover()
    const link = await screen.findByRole('link', { name: 'Grupo 4' })
    expect(link.getAttribute('href')).toBe('/groups/g4')
    const item = link.closest('li')!
    expect(within(item).getAllByRole('link')).toHaveLength(1)
    expect(item.textContent).toContain('groups.membersCount(4)')
    expect(item.textContent).toContain('groups.sala.memberNote')
  })

  it('una búsqueda nueva cancela la vieja: la respuesta tardía no pisa la nueva (B9)', async () => {
    const old = deferred<DiscoverGroupCard[]>()
    client.discoverGroups.mockResolvedValueOnce([card(1)])
    renderDiscover()
    await screen.findByRole('link', { name: 'Grupo 1' })

    client.discoverGroups.mockReturnValueOnce(old.promise)
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'ci' } })
    await waitFor(() => expect(lastQuery().q).toBe('ci'))
    const oldSignal = lastSignal()

    client.discoverGroups.mockResolvedValueOnce([card(9, { name: 'Club de cine' })])
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'cine' } })
    await waitFor(() => expect(lastQuery().q).toBe('cine'))
    expect(oldSignal.aborted).toBe(true)
    await screen.findByRole('link', { name: 'Club de cine' })

    await act(async () => old.resolve([card(7, { name: 'Club viejo' })]))
    expect(screen.queryByRole('link', { name: 'Club viejo' })).toBeNull()
    expect(screen.getByRole('link', { name: 'Club de cine' })).toBeTruthy()
  })

  it('sin resultados: con texto, «Ningún grupo con ese nombre»; sin texto, «con estos filtros»', async () => {
    client.discoverGroups.mockResolvedValue([])
    renderDiscover()
    await waitFor(() => expect(status().textContent).toBe('groups.sala.noResults'))
    expect(screen.queryByRole('list')).toBeNull()

    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'zzz' } })
    await waitFor(() => expect(status().textContent).toBe('groups.sala.noResultsQuery'))
  })

  it('los filtros son radios con nombre de grupo y mandan `scope` y `size`', async () => {
    client.discoverGroups.mockResolvedValue([card(1)])
    renderDiscover()
    await screen.findByRole('link', { name: 'Grupo 1' })

    const scope = screen.getByRole('group', { name: 'filters.scope' })
    const size = screen.getByRole('group', { name: 'filters.size' })
    expect((within(scope).getByRole('radio', { name: 'filters.all' }) as HTMLInputElement).checked).toBe(true)

    fireEvent.click(within(scope).getByRole('radio', { name: 'filters.scopeMember' }))
    await waitFor(() => expect(lastQuery().scope).toBe('joined'))
    expect((within(scope).getByRole('radio', { name: 'filters.scopeMember' }) as HTMLInputElement).checked).toBe(true)

    fireEvent.click(within(size).getByRole('radio', { name: 'filters.size_11_50' }))
    await waitFor(() => expect(lastQuery()).toMatchObject({ scope: 'joined', size: 'medium', offset: 0 }))
  })

  it('un error ya no dice «ningún grupo»: aviso con «Reintentar» que repite la búsqueda (B8)', async () => {
    client.discoverGroups.mockRejectedValueOnce(new ApiError('internal', 500))
    renderDiscover()
    const alert = await screen.findByRole('alert')
    expect(alert.textContent).toContain('groups.sala.discoverError')
    expect(status().textContent).toBe('')

    client.discoverGroups.mockResolvedValueOnce([card(3)])
    fireEvent.click(screen.getByRole('button', { name: 'errors.tryAgain' }))
    await screen.findByRole('link', { name: 'Grupo 3' })
    expect(screen.queryByRole('alert')).toBeNull()
    expect(client.discoverGroups).toHaveBeenCalledTimes(2)
  })

  it('«Cargar más» pide la página siguiente, dice que carga y lleva el foco al primer grupo nuevo', async () => {
    const page1 = Array.from({ length: 50 }, (_, i) => card(i + 1))
    client.discoverGroups.mockResolvedValueOnce(page1)
    renderDiscover()
    await screen.findByRole('link', { name: 'Grupo 1' })
    expect(status().textContent).toBe('groups.sala.resultsMore(50)')

    const more = deferred<DiscoverGroupCard[]>()
    client.discoverGroups.mockReturnValueOnce(more.promise)
    fireEvent.click(screen.getByRole('button', { name: 'groups.loadMore' }))
    expect(lastQuery()).toMatchObject({ offset: 50, limit: 50 })
    expect(screen.getByRole('button', { name: 'groups.loadMore' }).getAttribute('aria-busy')).toBe('true')
    expect(screen.getAllByRole('status').some((el) => el.textContent === 'groups.sala.loadingMore')).toBe(true)

    await act(async () => more.resolve([card(51), card(52)]))
    expect(document.activeElement).toBe(screen.getByRole('link', { name: 'Grupo 51' }))
    expect(screen.queryByRole('button', { name: 'groups.loadMore' })).toBeNull()
    expect(status().textContent).toBe('groups.sala.resultsCount(52)')
  })
})
