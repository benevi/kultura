// ============================================================
// KULTURA — /groups: HTML de la página (caracterización, fase 8.5 G1).
//
// Fija lo que pinta hoy `/groups` en el servidor (el `main`, lo que recibe
// `GroupsClient` y el esqueleto de `loading.tsx`) para que la bandera
// `SALA_GRUPOS` apagada lo deje EXACTAMENTE igual. La instantánea se sacó
// antes de tocar la página: si cambia, algo de «Sala» se ha colado. La pieza
// de cliente es un doble que escribe sus props.
// ============================================================

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import type { ReactElement } from 'react'
import type { Group, MyGroup, PendingGroupInvitation } from '@/lib/social/groups'

type Scenario = {
  user: { id: string } | null
  groups: Group[]
  mine: MyGroup[]
  invitations: PendingGroupInvitation[] | Error
}

const { state, stub } = vi.hoisted(() => ({
  stub: (name: string) => (props: Record<string, unknown>) => (
    <div data-stub={name} data-props={JSON.stringify(props)} />
  ),
  state: {
    s: null as unknown as Scenario,
    sala: null as Record<string, unknown> | null,
  },
}))

vi.mock('next/navigation', () => ({ redirect: vi.fn((to: string) => { throw new Error(`NEXT_REDIRECT ${to}`) }) }))
vi.mock('next-intl/server', () => ({
  getTranslations: vi.fn(async (ns?: string | { namespace: string }) => {
    const name = typeof ns === 'string' ? ns : ns?.namespace
    return (k: string) => `${name}.${k}`
  }),
}))
vi.mock('@/lib/supabase/server', () => ({
  createClient: vi.fn(async () => ({
    auth: { getUser: async () => ({ data: { user: state.s.user }, error: null }) },
  })),
}))
vi.mock('@/lib/social/groups', () => ({
  getUserGroups: vi.fn(async () => state.s.groups),
  getMyGroups: vi.fn(async () => state.s.mine),
  getPendingGroupInvitations: vi.fn(async () => {
    if (state.s.invitations instanceof Error) throw state.s.invitations
    return state.s.invitations
  }),
}))
vi.mock('@/lib/logger', () => ({ createLogger: () => ({ error: vi.fn(), warn: vi.fn(), info: vi.fn() }) }))
vi.mock('@/app/[locale]/(app)/groups/GroupsClient', () => ({ GroupsClient: stub('GroupsClient') }))
// Con «Sala» las piezas llegan por next/dynamic: aquí, dobles que guardan lo que reciben.
vi.mock('@/components/groups/sala/SalaGroupsLazy', () => ({
  SalaGroupsLazy: (props: Record<string, unknown>) => {
    state.sala = props
    return <div data-sala-stub="groups" />
  },
}))
vi.mock('@/components/groups/sala/SalaGroupsSkeletonLazy', () => ({
  SalaGroupsSkeletonLazy: (props: Record<string, unknown>) => (
    <div data-sala-stub="skeleton" data-props={JSON.stringify(props)} />
  ),
}))

import GroupsPage from '@/app/[locale]/(app)/groups/(indice)/page'
import GroupsLoading from '@/app/[locale]/(app)/groups/(indice)/loading'

const GROUPS: Group[] = [
  {
    id: 'g1',
    ownerId: 'u1',
    name: 'Club de cine',
    description: 'Hablamos de pelis',
    coverColor: '#123456',
    icon: null,
    isPublic: true,
    createdAt: '2026-01-01T00:00:00Z',
    memberRole: 'owner',
  },
  {
    id: 'g2',
    ownerId: 'u2',
    name: 'Club secreto',
    description: null,
    coverColor: 'var(--accent-pink)',
    icon: 'fox',
    isPublic: false,
    createdAt: '2026-01-02T00:00:00Z',
    memberRole: 'member',
  },
]

const MINE: MyGroup[] = [
  { id: 'g1', name: 'Club de cine', description: null, coverColor: '#123456', icon: null, isPublic: true, role: 'owner', memberCount: 3 },
]
const INVITATIONS: PendingGroupInvitation[] = [
  { id: 'i1', groupId: 'g9', groupName: 'Club privado', icon: null, coverColor: null, readable: false, inviter: { username: 'lucia' } },
]

async function renderPage(locale = 'es', ver?: string): Promise<string> {
  const el = (await GroupsPage({
    params: Promise.resolve({ locale }),
    searchParams: Promise.resolve(ver ? { ver } : {}),
  })) as ReactElement
  return renderToStaticMarkup(el)
}

beforeEach(() => {
  state.s = { user: { id: 'u1' }, groups: GROUPS, mine: MINE, invitations: INVITATIONS }
  state.sala = null
  delete process.env.SALA_GRUPOS
})
afterEach(() => {
  delete process.env.SALA_GRUPOS
})

describe('/groups sin «Sala» (SALA_GRUPOS apagada): marcado de hoy', () => {
  it('con grupos', async () => {
    expect(await renderPage()).toMatchSnapshot()
  })

  it('vacío y en inglés', async () => {
    state.s = { ...state.s, groups: [] }
    expect(await renderPage('en')).toMatchSnapshot()
  })

  it('con SALA_GRUPOS=0 tampoco hay «Sala» (ni con ?ver=descubrir)', async () => {
    const before = await renderPage()
    process.env.SALA_GRUPOS = '0'
    expect(await renderPage()).toBe(before)
    expect(await renderPage('es', 'descubrir')).toBe(before)
    expect(before).not.toContain('data-sala')
  })

  it('esqueleto de loading.tsx', async () => {
    const html = renderToStaticMarkup((await GroupsLoading()) as ReactElement)
    expect(html).toMatchSnapshot()
    expect(html).not.toContain('data-sala')
  })

  it('sin sesión, a /login', async () => {
    state.s = { ...state.s, user: null }
    await expect(renderPage()).rejects.toThrow('NEXT_REDIRECT /login')
  })
})

describe('/groups con «Sala» (SALA_GRUPOS=1)', () => {
  beforeEach(() => {
    process.env.SALA_GRUPOS = '1'
  })

  it('«Mis grupos» con las invitaciones pendientes', async () => {
    expect(await renderPage()).toBe('<div data-sala-stub="groups"></div>')
    expect(state.sala).toEqual({ view: 'mine', groups: MINE, invitations: INVITATIONS, invitationsError: false })
  })

  it('si fallan las invitaciones, sale igual con invitationsError', async () => {
    state.s = { ...state.s, invitations: new Error('boom') }
    await renderPage()
    expect(state.sala).toEqual({ view: 'mine', groups: MINE, invitations: [], invitationsError: true })
  })

  it('?ver=descubrir: la vista Descubrir, sin pedir grupos ni invitaciones', async () => {
    const { getMyGroups, getPendingGroupInvitations } = await import('@/lib/social/groups')
    vi.mocked(getMyGroups).mockClear()
    vi.mocked(getPendingGroupInvitations).mockClear()
    await renderPage('es', 'descubrir')
    expect(state.sala).toEqual({ view: 'discover', groups: [], invitations: [], invitationsError: false })
    expect(getMyGroups).not.toHaveBeenCalled()
    expect(getPendingGroupInvitations).not.toHaveBeenCalled()
  })

  it('si fallan los grupos, lanza (error.tsx)', async () => {
    const { getMyGroups } = await import('@/lib/social/groups')
    vi.mocked(getMyGroups).mockRejectedValueOnce(new Error('boom'))
    await expect(renderPage()).rejects.toThrow('boom')
  })

  it('loading.tsx pinta el esqueleto de «Sala» con el aviso de carga', async () => {
    const html = renderToStaticMarkup((await GroupsLoading()) as ReactElement)
    expect(html).toBe('<div data-sala-stub="skeleton" data-props="{&quot;loadingLabel&quot;:&quot;common.loading&quot;}"></div>')
  })

  it('sin sesión, a /login con vuelta a Grupos', async () => {
    state.s = { ...state.s, user: null }
    await expect(renderPage('en')).rejects.toThrow('NEXT_REDIRECT /en/login?next=%2Fen%2Fgroups')
  })
})
