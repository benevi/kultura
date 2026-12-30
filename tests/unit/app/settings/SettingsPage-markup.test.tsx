// ============================================================
// KULTURA — /settings: HTML de la página (caracterización, fase 8.5 A1).
//
// Fija lo que pinta hoy `/settings` en el servidor (el `main`, lo que recibe
// `SettingsForm` en cada caso y el esqueleto de `loading.tsx`) para que la
// bandera `SALA_AJUSTES` apagada lo deje EXACTAMENTE igual. La instantánea se
// sacó antes de tocar la página: si cambia, algo de «Sala» se ha colado. Las
// piezas de cliente son dobles que escriben sus props (el HTML de
// `SettingsForm` lo fija `tests/unit/settings/SettingsForm-markup.test.tsx`).
// ============================================================

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import type { ReactElement } from 'react'

type Scenario = {
  user: Record<string, unknown> | null
  profile: Record<string, unknown> | null
  platforms: { services: number[]; region: string } | null
  deletionRequestedAt: string | null
  migrated: boolean
  weekly: { weekly: boolean; consentedAt: string | null; optinRequestedAt: string | null } | null
}

const { state, stub } = vi.hoisted(() => ({
  // Las piezas de cliente: dobles que escriben lo que reciben.
  stub: (name: string) => (props: Record<string, unknown>) => {
    const { platformsSlot, ...rest } = props
    return (
      <div data-stub={name} data-props={JSON.stringify(rest)}>
        {platformsSlot as React.ReactNode}
      </div>
    )
  },
  state: {
    s: null as unknown as Scenario,
    usersSelect: null as string | null,
    ownId: null as string | null,
    sala: null as Record<string, unknown> | null,
  },
}))

vi.mock('next/navigation', () => ({ redirect: vi.fn((to: string) => { throw new Error(`NEXT_REDIRECT ${to}`) }) }))
vi.mock('next-intl/server', () => ({
  getTranslations: vi.fn(async (ns?: string) => (k: string) => `${ns}.${k}`),
}))
vi.mock('@/lib/supabase/server', () => ({
  createClient: vi.fn(async () => ({
    auth: { getUser: async () => ({ data: { user: state.s.user } }) },
    from: () => ({
      select: (cols: string) => {
        state.usersSelect = cols
        return { eq: () => ({ single: async () => ({ data: state.s.profile, error: null }) }) }
      },
    }),
  })),
}))
// Fase 8.5: idioma y visibilidad de la propia fila, en el servidor.
vi.mock('@/lib/account/own-private', () => ({
  readOwnPrivateColumns: vi.fn(async (id: string) => {
    state.ownId = id
    const p = state.s.profile as { preferred_locale?: string | null; library_visibility?: string | null } | null
    return p ? { created_at: null, preferred_locale: p.preferred_locale ?? null, library_visibility: p.library_visibility ?? null } : null
  }),
}))
vi.mock('@/lib/platforms/platforms', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/platforms/platforms')>()),
  readPlatforms: vi.fn(async () => state.s.platforms),
}))
vi.mock('@/lib/account/account-state', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/account/account-state')>()),
  readAccountState: vi.fn(async () => ({
    state: state.s.deletionRequestedAt ? { deletion_requested_at: state.s.deletionRequestedAt } : null,
    migrated: state.s.migrated,
  })),
}))
vi.mock('@/lib/email/config', () => ({
  weeklyEmailConfig: () => ({}),
  weeklyEmailAllowedFor: () => state.s.weekly !== null,
}))
vi.mock('@/lib/email/preferences', async (orig) => ({
  ...(await orig<typeof import('@/lib/email/preferences')>()),
  readWeeklyEmailPreference: vi.fn(async () => state.s.weekly),
}))
vi.mock('@/app/[locale]/(app)/settings/SettingsForm', () => ({ SettingsForm: stub('SettingsForm') }))
vi.mock('@/app/[locale]/(app)/settings/PlatformsSection', () => ({ PlatformsSection: stub('PlatformsSection') }))
// Con «Sala» las piezas llegan por next/dynamic: aquí, dobles que guardan lo que reciben.
vi.mock('@/components/settings/sala/SalaSettingsLazy', () => ({
  SalaSettingsLazy: (props: Record<string, unknown>) => {
    state.sala = props
    return <div data-sala-stub="settings" />
  },
}))
vi.mock('@/components/settings/sala/SalaSettingsSkeletonLazy', () => ({
  SalaSettingsSkeletonLazy: (props: Record<string, unknown>) => (
    <div data-sala-stub="skeleton" data-props={JSON.stringify(props)} />
  ),
}))

import SettingsPage from '@/app/[locale]/(app)/settings/(indice)/page'
import SettingsLoading from '@/app/[locale]/(app)/settings/(indice)/loading'

const USER = {
  id: 'u1',
  email: 'ana@example.com',
  email_confirmed_at: '2026-01-01T00:00:00Z',
  app_metadata: { provider: 'email', providers: ['email'] },
  user_metadata: { rating_scale: 'ten' },
  identities: [{ provider: 'email' }],
}

const PROFILE = {
  username: 'ana',
  bio: 'Cine coreano',
  avatar_color: 'red',
  avatar_icon: 'fox',
  preferred_locale: 'en',
  library_visibility: 'friends',
}

function scenario(over: Partial<Scenario> = {}): Scenario {
  return {
    user: USER,
    profile: PROFILE,
    platforms: { services: [8, 337], region: 'ES' },
    deletionRequestedAt: null,
    migrated: true,
    weekly: null,
    ...over,
  }
}

async function renderPage(query: Record<string, string> = {}, locale = 'es'): Promise<string> {
  const el = (await SettingsPage({
    params: Promise.resolve({ locale }),
    searchParams: Promise.resolve(query),
  })) as ReactElement
  return renderToStaticMarkup(el)
}

beforeEach(() => {
  state.s = scenario()
  state.usersSelect = null
  state.sala = null
  delete process.env.SALA_AJUSTES
})
afterEach(() => {
  delete process.env.SALA_AJUSTES
})

describe('/settings sin «Sala» (SALA_AJUSTES apagada): marcado de hoy', () => {
  it('completo: perfil, plataformas y borrado programado', async () => {
    state.s = scenario({ deletionRequestedAt: '2026-11-20T10:00:00Z' })
    expect(await renderPage({ email: 'confirmed' })).toMatchSnapshot()
    // B10 (A0): columnas explícitas.
    // Fase 8.5: idioma y visibilidad no van por la sesión, sino por own-private con el id de la sesión.
    expect(state.usersSelect).toBe('username, bio, avatar_color, avatar_icon')
    expect(state.ownId).toBe(USER.id)
  })

  it('mínimo: sin plataformas, sin migración, valores raros', async () => {
    state.s = scenario({
      platforms: null,
      migrated: false,
      profile: { username: 'ana', bio: null, avatar_color: null, avatar_icon: null, preferred_locale: null, library_visibility: 'nadie' },
    })
    expect(await renderPage({}, 'en')).toMatchSnapshot()
  })

  it('correo semanal pendiente de confirmar', async () => {
    state.s = scenario({
      weekly: { weekly: false, consentedAt: null, optinRequestedAt: new Date(Date.now() - 60_000).toISOString() },
    })
    const html = await renderPage()
    expect(html).toContain('&quot;initialWeeklyEmail&quot;:{&quot;weekly&quot;:false,&quot;consentedAt&quot;:null,&quot;pending&quot;:true}')
  })

  it('demo: sin visibilidad ni correo semanal', async () => {
    state.s = scenario({ user: { ...USER, app_metadata: { demo: true } } })
    expect(await renderPage()).toMatchSnapshot()
  })

  it('con SALA_AJUSTES=0 tampoco hay «Sala»', async () => {
    const before = await renderPage()
    process.env.SALA_AJUSTES = '0'
    const html = await renderPage()
    expect(html).not.toContain('data-sala')
    expect(html).toBe(before)
  })

  it('esqueleto de loading.tsx', async () => {
    const html = renderToStaticMarkup((await SettingsLoading()) as ReactElement)
    expect(html).toMatchSnapshot()
    expect(html).not.toContain('data-sala')
  })

  it('sin sesión, a /login con vuelta a Ajustes', async () => {
    state.s = scenario({ user: null })
    await expect(renderPage()).rejects.toThrow('NEXT_REDIRECT /es/login?next=%2Fes%2Fsettings')
  })
})

describe('/settings con «Sala» (SALA_AJUSTES=1)', () => {
  beforeEach(() => {
    process.env.SALA_AJUSTES = '1'
  })

  it('Ajustes de «Sala» sustituye a los de hoy, con los mismos datos', async () => {
    state.s = scenario({ deletionRequestedAt: '2026-11-20T10:00:00Z' })
    const html = await renderPage({ email: 'confirmed' })
    expect(html).toBe('<div data-sala-stub="settings"></div>')
    expect(state.sala).toEqual({
      initialUsername: 'ana',
      initialBio: 'Cine coreano',
      initialAvatarColor: 'red',
      initialAvatarIcon: 'fox',
      initialLocale: 'en',
      userEmail: 'ana@example.com',
      isDemo: false,
      emailConfirmed: true,
      initialLibraryVisibility: 'friends',
      deletionRequestedAt: '2026-11-20T10:00:00Z',
      graceDays: 7,
      hasPassword: true,
      initialRatingScale: 'ten',
      initialWeeklyEmail: null,
      // A2: los datos, no la pieza de hoy.
      initialPlatforms: { services: [8, 337], region: 'ES' },
    })
  })

  it('loading.tsx pinta el esqueleto de «Sala» con el aviso de carga', async () => {
    const html = renderToStaticMarkup((await SettingsLoading()) as ReactElement)
    expect(html).toBe('<div data-sala-stub="skeleton" data-props="{&quot;loadingLabel&quot;:&quot;common.loading&quot;}"></div>')
  })

  it('sin sesión, a /login también', async () => {
    state.s = scenario({ user: null })
    await expect(renderPage()).rejects.toThrow('NEXT_REDIRECT')
  })
})
