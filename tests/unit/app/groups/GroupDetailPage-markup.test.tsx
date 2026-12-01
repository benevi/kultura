// ============================================================
// KULTURA — /groups/[id]: HTML de la página (caracterización, fase 8.5 G3).
//
// Fija lo que pinta hoy el detalle de un grupo en el servidor (la cabecera,
// lo que reciben sus piezas de cliente, «Miembros», el título de la pestaña
// y el esqueleto de `loading.tsx`) para que la bandera `SALA_GRUPOS` apagada
// lo deje EXACTAMENTE igual. La instantánea se sacó antes de tocar la
// página. Las piezas de cliente son dobles que escriben sus props.
// ============================================================

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import type { ReactElement } from 'react'
import type { Group, GroupBan, GroupMember, GroupPost } from '@/lib/social/groups'

type Scenario = {
  user: { id: string } | null
  group: Group | null
  role: 'owner' | 'member' | null
  members: GroupMember[]
  posts: GroupPost[]
  count: number | null
  bans?: GroupBan[] | 'error'
}

const { state, stub } = vi.hoisted(() => ({
  stub: (name: string) => (props: Record<string, unknown>) => {
    const { children: _c, ...rest } = props
    return <div data-stub={name} data-props={JSON.stringify(rest)} />
  },
  state: {
    s: null as unknown as Scenario,
    sala: null as Record<string, unknown> | null,
  },
}))

vi.mock('next/navigation', () => ({
  redirect: vi.fn((to: string) => { throw new Error(`NEXT_REDIRECT ${to}`) }),
  notFound: vi.fn(() => { throw new Error('NEXT_NOT_FOUND') }),
}))
vi.mock('next-intl/server', () => ({
  getTranslations: vi.fn(async (ns?: string | { namespace: string }) => {
    const name = typeof ns === 'string' ? ns : ns?.namespace
    return (k: string, v?: Record<string, unknown>) => `${name}.${k}${v ? `(${Object.values(v).join('|')})` : ''}`
  }),
}))
vi.mock('@/lib/supabase/server', () => ({
  createClient: vi.fn(async () => ({
    auth: { getUser: async () => ({ data: { user: state.s.user }, error: null }) },
  })),
}))
vi.mock('@/lib/social/groups', async (importOriginal) => ({
  GROUP_FEED_PAGE: 50,
  GROUP_MEMBERS_PAGE: 20,
  groupFeedCursor: (await importOriginal<typeof import('@/lib/social/groups')>()).groupFeedCursor,
  getGroupById: vi.fn(async () => state.s.group),
  getMemberRole: vi.fn(async () => state.s.role),
  getGroupMembers: vi.fn(async (_id: string, limit: number) => state.s.members.slice(0, limit)),
  getGroupPosts: vi.fn(async () => state.s.posts),
  getGroupMemberCount: vi.fn(async () => state.s.count),
  getGroupBans: vi.fn(async () => {
    if (state.s.bans === 'error') throw new Error('bans')
    return state.s.bans ?? []
  }),
}))
vi.mock('@/lib/groups/blocks', () => ({
  groupViewFor: vi.fn(async (_c: unknown, _v: string, input: { members: GroupMember[]; posts: GroupPost[] }) => ({
    listedMembers: input.members,
    previewMembers: input.members,
    posts: input.posts,
    memberCount: input.members.length,
  })),
}))
vi.mock('@/lib/logger', () => ({ createLogger: () => ({ error: vi.fn(), warn: vi.fn(), info: vi.fn() }) }))
vi.mock('@/app/[locale]/(app)/groups/[id]/GroupFeed', () => ({ GroupFeed: stub('GroupFeed') }))
vi.mock('@/app/[locale]/(app)/groups/[id]/JoinGroupButton', () => ({ JoinGroupButton: stub('JoinGroupButton') }))
vi.mock('@/app/[locale]/(app)/groups/[id]/InviteButton', () => ({ InviteButton: stub('InviteButton') }))
vi.mock('@/app/[locale]/(app)/groups/[id]/MemberRemoveButton', () => ({ MemberRemoveButton: stub('MemberRemoveButton') }))
vi.mock('@/components/social/ReportButton', () => ({ ReportButton: stub('ReportButton') }))
// Con «Sala» la cabecera llega por next/dynamic: aquí, dobles que guardan lo que reciben.
vi.mock('@/components/groups/sala/SalaGroupDetailLazy', () => ({
  SalaGroupDetailLazy: (props: Record<string, unknown>) => {
    const { children, ...rest } = props
    state.sala = rest
    return <div data-sala-stub="detail">{children as React.ReactNode}</div>
  },
}))
vi.mock('@/components/groups/sala/SalaGroupFeedLazy', () => ({ SalaGroupFeedLazy: stub('SalaGroupFeed') }))
vi.mock('@/components/groups/sala/SalaGroupMembersLazy', () => ({ SalaGroupMembersLazy: stub('SalaGroupMembers') }))
vi.mock('@/components/groups/sala/SalaGroupBansLazy', () => ({ SalaGroupBansLazy: stub('SalaGroupBans') }))
vi.mock('@/components/groups/sala/SalaGroupDetailSkeletonLazy', () => ({
  SalaGroupDetailSkeletonLazy: (props: Record<string, unknown>) => (
    <div data-sala-stub="skeleton" data-props={JSON.stringify(props)} />
  ),
}))

import GroupPage, { generateMetadata } from '@/app/[locale]/(app)/groups/[id]/page'
import { GROUP_FEED_PAGE, getGroupBans, getGroupMembers } from '@/lib/social/groups'
import GroupDetailLoading from '@/app/[locale]/(app)/groups/[id]/loading'

const ID = '00000000-0000-4000-8000-0000000000a1'

function member(id: string, username: string, role: 'owner' | 'member'): GroupMember {
  return {
    groupId: ID,
    userId: id,
    role,
    joinedAt: '2026-01-01T00:00:00Z',
    user: { id, username, avatarColor: '#123456', avatarInitials: username.slice(0, 2).toUpperCase() },
  } as GroupMember
}

const GROUP: Group = {
  id: ID,
  ownerId: 'u2',
  name: 'Club de lectura',
  description: 'Leemos juntos',
  coverColor: '#E82020',
  icon: null,
  isPublic: true,
  createdAt: '2026-01-01T00:00:00Z',
}
const MEMBERS = [member('u2', 'lucia', 'owner'), member('u1', 'ana', 'member')]

function bansProps(html: string) {
  const m = html.match(/data-stub="SalaGroupBans" data-props="([^"]*)"/)
  return m ? JSON.parse(m[1].replace(/&quot;/g, '"')) : null
}

function membersProps(html: string) {
  return JSON.parse(html.match(/data-stub="SalaGroupMembers" data-props="([^"]*)"/)![1].replace(/&quot;/g, '"'))
}

async function renderPage(locale = 'es', id = ID): Promise<string> {
  const el = (await GroupPage({ params: Promise.resolve({ locale, id }) })) as ReactElement
  return renderToStaticMarkup(el)
}

beforeEach(() => {
  state.s = { user: { id: 'u1' }, group: GROUP, role: 'member', members: MEMBERS, posts: [], count: 35 }
  state.sala = null
  delete process.env.SALA_GRUPOS
})
afterEach(() => {
  delete process.env.SALA_GRUPOS
})

describe('/groups/[id] sin «Sala» (SALA_GRUPOS apagada): marcado de hoy', () => {
  it('miembro de un público', async () => {
    expect(await renderPage()).toMatchSnapshot()
  })

  it('dueño de un privado con icono, en inglés', async () => {
    state.s = { ...state.s, group: { ...GROUP, ownerId: 'u1', isPublic: false, icon: 'fox', description: null }, role: 'owner' }
    expect(await renderPage('en')).toMatchSnapshot()
  })

  it('no miembro de un público', async () => {
    state.s = { ...state.s, role: null }
    expect(await renderPage()).toMatchSnapshot()
  })

  it('título de la pestaña: «Grupo»', async () => {
    expect(await generateMetadata({ params: Promise.resolve({ locale: 'es', id: ID }) })).toEqual({ title: 'groups.title' })
  })

  it('con SALA_GRUPOS=0 tampoco hay «Sala»', async () => {
    const before = await renderPage()
    process.env.SALA_GRUPOS = '0'
    expect(await renderPage()).toBe(before)
    expect(before).not.toContain('data-sala')
  })

  it('esqueleto de loading.tsx', async () => {
    const html = renderToStaticMarkup((await GroupDetailLoading()) as ReactElement)
    expect(html).toMatchSnapshot()
    expect(html).not.toContain('data-sala')
  })

  it('id que no es uuid: 404; grupo que no se ve: 404', async () => {
    await expect(renderPage('es', 'nope')).rejects.toThrow('NEXT_NOT_FOUND')
    state.s = { ...state.s, group: null }
    await expect(renderPage()).rejects.toThrow('NEXT_NOT_FOUND')
  })
})

describe('/groups/[id] con «Sala» (SALA_GRUPOS=1)', () => {
  beforeEach(() => {
    process.env.SALA_GRUPOS = '1'
  })

  it('la cabecera de «Sala» recibe el grupo, el número real de miembros y quién mira; debajo, el muro y «Miembros» de «Sala»', async () => {
    const html = await renderPage()
    expect(state.sala).toEqual({
      group: { id: ID, name: 'Club de lectura', description: 'Leemos juntos', coverColor: '#E82020', icon: null, isPublic: true },
      memberCount: 35,
      isMember: true,
      isOwner: false,
      canJoin: true,
    })
    expect(html.startsWith('<div data-sala-stub="detail"><div class="grid md:grid-cols-3 gap-6">')).toBe(true)
    expect(html).toContain('data-stub="SalaGroupFeed"')
    expect(html).not.toContain('data-stub="GroupFeed"')
    expect(html).not.toContain('data-stub="JoinGroupButton"')
    const feed = html.match(/data-stub="SalaGroupFeed" data-props="([^"]*)"/)![1].replace(/&quot;/g, '"')
    expect(JSON.parse(feed)).toEqual({ groupId: ID, currentUserId: 'u1', initialPosts: [], initialCursor: null, isOwner: false })
    expect(html).not.toContain('data-stub="MemberRemoveButton"')
    expect(membersProps(html)).toEqual({
      groupId: ID,
      initialMembers: [
        { userId: 'u2', username: 'lucia', avatarColor: '#123456', avatarInitials: 'LU', role: 'owner' },
        { userId: 'u1', username: 'ana', avatarColor: '#123456', avatarInitials: 'AN', role: 'member' },
      ],
      memberCount: 35,
      nextOffset: null,
      isMember: true,
      isOwner: false,
    })
  })

  it('«Miembros» (G5): con más de 20, los 20 primeros y «Ver todos» desde el 20; se pide uno de más', async () => {
    const many = [member('u2', 'lucia', 'owner'), ...Array.from({ length: 24 }, (_, i) => member(`m${i}`, `socio${i}`, 'member'))]
    state.s = { ...state.s, members: many }
    const html = await renderPage()
    const props = membersProps(html)
    expect(props.initialMembers).toHaveLength(20)
    expect(props.nextOffset).toBe(20)
    expect(vi.mocked(getGroupMembers)).toHaveBeenLastCalledWith(ID, 21)
  })

  it('«Miembros» (G5): a quien no es miembro, solo el número (Q5)', async () => {
    state.s = { ...state.s, role: null }
    const props = membersProps(await renderPage())
    expect(props).toMatchObject({ initialMembers: [], isMember: false, nextOffset: null, memberCount: 35 })
  })

  it('el muro (G4): con una página llena, el cursor de «Ver anteriores» es la más antigua', async () => {
    const posts = Array.from({ length: GROUP_FEED_PAGE }, (_, i) => ({
      id: `p${i}`,
      content: 'x',
      created_at: new Date(Date.UTC(2026, 10, 30) - i * 60_000).toISOString(),
      user_id: 'u2',
      users: null,
    }))
    state.s = { ...state.s, posts }
    const html = await renderPage()
    const feed = JSON.parse(html.match(/data-stub="SalaGroupFeed" data-props="([^"]*)"/)![1].replace(/&quot;/g, '"'))
    expect(feed.initialCursor).toBe(posts[GROUP_FEED_PAGE - 1].created_at)
    expect(feed.initialPosts).toHaveLength(GROUP_FEED_PAGE)
  })

  it('quien no es miembro ve el aviso de unirse, en «Sala» y sin muro', async () => {
    state.s = { ...state.s, role: null }
    const html = await renderPage()
    expect(html).toContain('<p class="sala-type-text text-sala-ink-secondary">groups.joinHint</p>')
    expect(html).not.toContain('SalaGroupFeed')
  })

  it('«Vetados» (G6): el dueño los recibe debajo de «Miembros»', async () => {
    state.s = {
      ...state.s,
      user: { id: 'u2' },
      role: 'owner',
      bans: [{ userId: 'b1', username: 'bruno', avatarColor: '#654321', avatarInitials: 'BR', bannedAt: '2026-11-01T00:00:00Z' }],
    }
    const html = await renderPage()
    expect(bansProps(html)).toEqual({
      groupId: ID,
      initialBans: [{ userId: 'b1', username: 'bruno', avatarColor: '#654321', avatarInitials: 'BR' }],
    })
    expect(vi.mocked(getGroupBans)).toHaveBeenCalledWith(ID)
    expect(html.indexOf('data-stub="SalaGroupMembers"')).toBeLessThan(html.indexOf('data-stub="SalaGroupBans"'))
    expect(state.sala).toMatchObject({ isOwner: true })
  })

  it('«Vetados» (G6): si la lectura falla, null (la sección lo dice); quien no es dueño no los pide', async () => {
    state.s = { ...state.s, user: { id: 'u2' }, role: 'owner', bans: 'error' }
    expect(bansProps(await renderPage())).toEqual({ groupId: ID, initialBans: null })

    vi.mocked(getGroupBans).mockClear()
    state.s = { ...state.s, user: { id: 'u1' }, role: 'member', bans: [] }
    const html = await renderPage()
    expect(bansProps(html)).toBeNull()
    expect(vi.mocked(getGroupBans)).not.toHaveBeenCalled()
  })

  it('sin «Sala», el dueño no pide los vetados', async () => {
    delete process.env.SALA_GRUPOS
    vi.mocked(getGroupBans).mockClear()
    state.s = { ...state.s, user: { id: 'u2' }, role: 'owner' }
    const html = await renderPage()
    expect(bansProps(html)).toBeNull()
    expect(vi.mocked(getGroupBans)).not.toHaveBeenCalled()
  })

  it('sin «Sala», «Miembros» pide 20 como siempre', async () => {
    delete process.env.SALA_GRUPOS
    await renderPage()
    expect(vi.mocked(getGroupMembers)).toHaveBeenLastCalledWith(ID, 20)
  })

  it('si falla la cuenta, el número de la lista cargada', async () => {
    state.s = { ...state.s, count: null }
    await renderPage()
    expect(state.sala?.memberCount).toBe(2)
  })

  it('un privado no se ofrece a quien no es miembro', async () => {
    state.s = { ...state.s, group: { ...GROUP, isPublic: false }, role: null }
    await renderPage()
    expect(state.sala).toMatchObject({ isMember: false, canJoin: false })
  })

  it('la pestaña dice el nombre del grupo (B16); si no se ve, «Grupo»', async () => {
    expect(await generateMetadata({ params: Promise.resolve({ locale: 'es', id: ID }) })).toEqual({ title: 'Club de lectura' })
    state.s = { ...state.s, group: null }
    expect(await generateMetadata({ params: Promise.resolve({ locale: 'es', id: ID }) })).toEqual({ title: 'groups.title' })
    expect(await generateMetadata({ params: Promise.resolve({ locale: 'es', id: 'nope' }) })).toEqual({ title: 'groups.title' })
  })

  it('loading.tsx pinta el esqueleto de «Sala»', async () => {
    const html = renderToStaticMarkup((await GroupDetailLoading()) as ReactElement)
    expect(html).toBe('<div data-sala-stub="skeleton" data-props="{&quot;loadingLabel&quot;:&quot;common.loading&quot;}"></div>')
  })
})
