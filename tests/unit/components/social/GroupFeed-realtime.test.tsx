// ============================================================
// KULTURA — Muro del grupo en tiempo real (fase 8.5 G0d)
// La publicación nueva se pide a la API (que da 404 con un bloqueo con el
// autor): si falla, no se enseña. Antes se pintaba con el autor leído
// directamente de `users`, sin mirar bloqueos.
// ============================================================

import { describe, it, expect, vi, beforeEach } from 'vitest'
import { screen, act } from '@testing-library/react'
import { renderEs } from '../../moderation/intl'

const { handlers, mockFetchPost, mockFrom } = vi.hoisted(() => ({
  handlers: [] as ((payload: { new: Record<string, unknown> }) => Promise<void>)[],
  mockFetchPost: vi.fn(),
  mockFrom: vi.fn(),
}))

vi.mock('@/i18n/navigation', () => ({ useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }) }))
vi.mock('@/lib/supabase/client', () => ({
  createClient: () => {
    const channel = {
      on: (_e: string, _f: unknown, cb: (payload: { new: Record<string, unknown> }) => Promise<void>) => {
        handlers.push(cb)
        return channel
      },
      subscribe: () => channel,
    }
    return { channel: () => channel, removeChannel: vi.fn(), from: mockFrom }
  },
}))
vi.mock('@/lib/groups/client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/groups/client')>()),
  fetchGroupPost: (...a: unknown[]) => mockFetchPost(...a),
}))

import { GroupFeed } from '@/app/[locale]/(app)/groups/[id]/GroupFeed'

const G1 = '11111111-1111-4111-8111-111111111111'
const NEW = { id: 'p-new', content: 'nuevo', created_at: '2026-11-30T10:00:00Z', user_id: 'u-x', group_id: G1 }

beforeEach(() => {
  handlers.length = 0
  mockFetchPost.mockReset()
  mockFrom.mockReset()
})

describe('GroupFeed · tiempo real', () => {
  it('pide la publicación a la API y la pinta con su autor', async () => {
    mockFetchPost.mockResolvedValue({ ...NEW, users: { username: 'ana', avatar_color: 'pink', avatar_initials: 'AN' } })
    renderEs(<GroupFeed groupId={G1} currentUserId="me" initialPosts={[]} />)
    await act(async () => {
      await handlers[0]({ new: NEW })
    })
    expect(mockFetchPost).toHaveBeenCalledWith(G1, 'p-new')
    expect(screen.getByText('nuevo')).toBeInTheDocument()
    expect(mockFrom).not.toHaveBeenCalled()
  })

  it('si la API dice 404 (bloqueo con el autor), no se pinta', async () => {
    mockFetchPost.mockRejectedValue(Object.assign(new Error('Post not found'), { status: 404 }))
    renderEs(<GroupFeed groupId={G1} currentUserId="me" initialPosts={[]} />)
    await act(async () => {
      await handlers[0]({ new: NEW })
    })
    expect(screen.queryByText('nuevo')).not.toBeInTheDocument()
  })
})
