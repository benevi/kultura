// ============================================================
// F-25 — Secciones de Inicio (Server Components):
//  - «Actividad reciente» (PRO-7): con un amigo que actualizó su biblioteca
//    hay ≥ 1 evento; sin amigos, la invitación a añadirlos.
//  - «Esta noche en tus plataformas» (PRO-6): sin migración no sale; sin
//    plataformas, la invitación a elegirlas; con ellas, solo lo disponible.
// ============================================================

import { describe, it, expect, vi, beforeEach } from 'vitest'
import { isValidElement, type ReactElement, type ReactNode } from 'react'
import { fakeSupabase, type FakeClient } from './fake-supabase'

let client: FakeClient
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => client }))
vi.mock('next-intl/server', () => ({
  getTranslations: async (ns?: string) => {
    const t = (key: string, values?: Record<string, unknown>) =>
      `${ns}.${key}${values ? JSON.stringify(values) : ''}`
    t.rich = (key: string, values: Record<string, unknown>) => `${ns}.${key}${JSON.stringify(
      Object.fromEntries(Object.entries(values).filter(([, v]) => typeof v !== 'function')),
    )}`
    return t
  },
}))
vi.mock('@/i18n/navigation', () => ({ Link: () => null }))
const providers = vi.hoisted(() => ({ movie: vi.fn(), tv: vi.fn() }))
vi.mock('@/lib/api/tmdb', () => ({ getMovieProviders: providers.movie, getTVProviders: providers.tv }))

import { FriendProfileActivity, FriendsActivity, TonightOnMyPlatforms } from '@/app/[locale]/(app)/home/sections'
import { TonightClient } from '@/app/[locale]/(app)/home/TonightClient'

function text(node: ReactNode): string {
  if (node == null || typeof node === 'boolean') return ''
  if (typeof node === 'string' || typeof node === 'number') return String(node)
  if (Array.isArray(node)) return node.map(text).join(' ')
  if (isValidElement(node)) return text((node as ReactElement<{ children?: ReactNode }>).props.children)
  return ''
}

const ME = 'me'

describe('FriendsActivity', () => {
  beforeEach(() => vi.clearAllMocks())

  it('un amigo que actualizó su biblioteca → al menos un evento, con su nota', async () => {
    client = fakeSupabase({
      tables: {
        friendships: [{ data: [{ requester_id: ME, receiver_id: 'f1' }], error: null }],
        user_media: [{
          data: [{
            id: 'um1', user_id: 'f1', media_id: 'movie_550', status: 'completed', score: 5, rating10: 10,
            created_at: '2026-10-01T00:00:00Z', updated_at: new Date().toISOString(),
            user: { id: 'f1', username: 'lucia', avatar_color: 'blue', avatar_initials: 'LU' },
            media: { id: 'movie_550', title: 'El club de la lucha', poster: null, type: 'movie' },
          }],
          error: null,
        }],
      },
    })
    const tree = await FriendsActivity({ userId: ME, locale: 'es' })
    const out = text(tree)
    expect(out).toContain('home.recentActivity')
    expect(out).toContain('home.activity.completed{"user":"lucia","title":"El club de la lucha"}')
    expect(out).toContain('home.activityScore{"score":5}')
  })

  it('la nota va sin redondear y en la escala de quien mira', async () => {
    const row = {
      id: 'um1', user_id: 'f1', media_id: 'movie_550', status: 'completed', rating10: 7,
      created_at: '2026-10-01T00:00:00Z', updated_at: new Date().toISOString(),
      user: { id: 'f1', username: 'lucia', avatar_color: 'blue', avatar_initials: 'LU' },
      media: { id: 'movie_550', title: 'El club de la lucha', poster: null, type: 'movie' },
    }
    const show = async (scale: 'stars' | 'ten') => {
      client = fakeSupabase({
        tables: {
          friendships: [{ data: [{ requester_id: ME, receiver_id: 'f1' }], error: null }],
          user_media: [{ data: [row], error: null }],
        },
      })
      return text(await FriendsActivity({ userId: ME, locale: 'es', scale }))
    }
    expect(await show('stars')).toContain('home.activityScore{"score":3.5}')
    expect(await show('ten')).toContain('home.activityScoreTen{"score":7}')
  })

  it('sin amigos: la invitación a añadirlos (no "sin actividad")', async () => {
    client = fakeSupabase({ tables: { friendships: [{ data: [], error: null }] } })
    const out = text(await FriendsActivity({ userId: ME, locale: 'es' }))
    expect(out).toContain('home.noFriends')
    expect(out).not.toContain('home.noActivity')
  })

  it('con amigos pero sin movimientos: "sin actividad"', async () => {
    client = fakeSupabase({
      tables: {
        friendships: [{ data: [{ requester_id: 'f1', receiver_id: ME }], error: null }],
        user_media: [{ data: [], error: null }],
      },
    })
    expect(text(await FriendsActivity({ userId: ME, locale: 'es' }))).toContain('home.noActivity')
  })

  it('si falla la lectura, la sección no sale (Inicio sigue)', async () => {
    client = fakeSupabase({ tables: { friendships: [{ data: null, error: { message: 'x' } }] } })
    expect(await FriendsActivity({ userId: ME, locale: 'es' })).toBeNull()
  })
})

// PRO-7 en el perfil de un amigo: su actividad, solo la suya.
describe('FriendProfileActivity', () => {
  beforeEach(() => vi.clearAllMocks())

  it('lo último del amigo, consultando SOLO su biblioteca y sin releer amistades', async () => {
    client = fakeSupabase({
      tables: {
        user_media: [{
          data: [{
            id: 'um1', user_id: 'f1', media_id: 'tv_1396', status: 'in_progress', score: null,
            created_at: '2026-10-01T00:00:00Z', updated_at: new Date().toISOString(),
            user: { id: 'f1', username: 'lucia', avatar_color: 'blue', avatar_initials: 'LU' },
            media: { id: 'tv_1396', title: 'Breaking Bad', poster: null, type: 'tv' },
          }],
          error: null,
        }],
      },
    })
    const out = text(await FriendProfileActivity({ viewerId: ME, friendId: 'f1', locale: 'es' }))
    expect(out).toContain('home.recentActivity')
    expect(out).toContain('home.activity.in_progress{"user":"lucia","title":"Breaking Bad"}')
    expect(client.calls.map((c) => c.table)).toEqual(['user_media'])
    const filter = client.calls[0].ops.find((o) => o.name === 'in')
    expect(filter?.args).toEqual(['user_id', ['f1']])
  })

  it('con «Sala» (fase 8.5 P2): los mismos apuntes con la vista de Inicio, en lista', async () => {
    client = fakeSupabase({
      tables: {
        user_media: [{
          data: [{
            id: 'um1', user_id: 'f1', media_id: 'tv_1396', status: 'in_progress', score: null,
            created_at: '2026-10-01T00:00:00Z', updated_at: new Date().toISOString(),
            user: { id: 'f1', username: 'lucia', avatar_color: 'blue', avatar_initials: 'LU' },
            media: { id: 'tv_1396', title: 'Breaking Bad', poster: null, type: 'tv' },
          }],
          error: null,
        }],
      },
    })
    const out = (await FriendProfileActivity({ viewerId: ME, friendId: 'f1', locale: 'es', sala: true })) as ReactElement<{
      entries: { username: string; mediaTitle: string; href: string; status: string }[]
      state: string
    }>
    expect(out.props.state).toBe('list')
    expect(out.props.entries).toHaveLength(1)
    expect(out.props.entries[0]).toMatchObject({
      username: 'lucia',
      mediaTitle: 'Breaking Bad',
      href: '/media/tv/1396',
      status: 'in_progress',
    })
  })

  it('sin actividad o si falla la lectura, no sale nada', async () => {
    client = fakeSupabase({ tables: { user_media: [{ data: [], error: null }] } })
    expect(await FriendProfileActivity({ viewerId: ME, friendId: 'f1', locale: 'es' })).toBeNull()
    client = fakeSupabase({ tables: { user_media: [{ data: null, error: { message: 'x' } }] } })
    expect(await FriendProfileActivity({ viewerId: ME, friendId: 'f1', locale: 'es' })).toBeNull()
  })
})

describe('TonightOnMyPlatforms', () => {
  beforeEach(() => vi.clearAllMocks())

  it('sin la migración (tabla inexistente) no sale nada', async () => {
    client = fakeSupabase({ tables: { user_streaming_services: [{ data: null, error: { code: 'PGRST205', message: 'no table' } }] } })
    expect(await TonightOnMyPlatforms({ userId: ME, locale: 'es' })).toBeNull()
  })

  it('sin plataformas marcadas: invitación a elegirlas, sin consultar TMDB', async () => {
    // Sin fila (nunca las guardó) = ninguna marcada.
    client = fakeSupabase({ tables: { user_streaming_services: [{ data: null, error: null }] } })
    const out = text(await TonightOnMyPlatforms({ userId: ME, locale: 'es' }))
    expect(out).toContain('platforms.tonightSetup')
    expect(providers.movie).not.toHaveBeenCalled()
  })

  it('con Netflix y Filmin: solo los pendientes disponibles en ellas', async () => {
    client = fakeSupabase({
      tables: {
        user_streaming_services: [{ data: { services: [8, 63], region: 'ES' }, error: null }],
        user_media: [{
          data: [
            { media_id: 'movie_1', media: { id: 'movie_1', title: 'En Netflix', poster: null, type: 'movie' } },
            { media_id: 'movie_2', media: { id: 'movie_2', title: 'En Disney+', poster: null, type: 'movie' } },
            { media_id: 'book_3', media: { id: 'book_3', title: 'Libro', poster: null, type: 'book' } },
          ],
          error: null,
        }],
      },
    })
    providers.movie.mockImplementation(async (id: number) => ({
      results: { ES: { flatrate: [id === 1 ? { provider_id: 8, provider_name: 'Netflix' } : { provider_id: 337, provider_name: 'Disney Plus' }] } },
    }))
    const el = (await TonightOnMyPlatforms({ userId: ME, locale: 'es' })) as ReactElement<{ picks: Array<{ title: string }>; platforms: string[] }>
    expect(el.type).toBe(TonightClient)
    expect(el.props.picks.map((p) => p.title)).toEqual(['En Netflix'])
    expect(el.props.platforms).toEqual(['Netflix', 'Filmin'])
    // Región guardada: ES.
    expect(providers.movie).toHaveBeenCalledWith(1, 'ES', 'es')
  })
})
