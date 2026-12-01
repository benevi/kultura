// ============================================================
// KULTURA — El muro de un grupo en «Sala» (fase 8.5 G4): publicar con
// etiqueta y contador, la lista de `article`, borrar con confirmación y el
// foco a la siguiente (B12), el tiempo real de altas y bajas tras «Ver N
// publicaciones nuevas» (B13, Q10) y «Ver anteriores» con cursor (B14).
// ============================================================

import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import type { GroupPostWithAuthor } from '@/lib/groups/client'

const client = vi.hoisted(() => ({
  createGroupPost: vi.fn(),
  deleteGroupPost: vi.fn(),
  fetchGroupPost: vi.fn(),
  fetchOlderGroupPosts: vi.fn(),
}))

type Handler = (payload: { new?: Record<string, unknown>; old?: Record<string, unknown> }) => unknown
const rt = vi.hoisted(() => ({
  handlers: {} as Record<string, Handler>,
  filters: {} as Record<string, string | undefined>,
  removed: vi.fn(),
}))

vi.mock('@/lib/supabase/client', () => ({
  createClient: () => {
    const channel = {
      on: (_type: string, cfg: { event: string; filter?: string }, cb: Handler) => {
        rt.handlers[cfg.event] = cb
        rt.filters[cfg.event] = cfg.filter
        return channel
      },
      subscribe: () => channel,
    }
    return { channel: () => channel, removeChannel: rt.removed }
  },
}))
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
vi.mock('@/components/social/ReportButton', () => ({
  ReportButton: (props: { targetId: string; contextLabel?: string; skin?: string }) => (
    <button type="button" data-report={props.targetId} data-skin={props.skin}>
      report {props.contextLabel}
    </button>
  ),
}))

import { SalaGroupFeed, type SalaGroupFeedProps } from '@/components/groups/sala/SalaGroupFeed'

const ME = 'u-me'

function post(id: string, userId = 'u-ana', username = 'ana', minutesAgo = 5): GroupPostWithAuthor {
  return {
    id,
    content: `texto ${id}`,
    created_at: new Date(Date.now() - minutesAgo * 60_000).toISOString(),
    user_id: userId,
    users: { username, avatar_color: '#123456', avatar_initials: username.slice(0, 2).toUpperCase() },
  }
}

function renderFeed(props: Partial<SalaGroupFeedProps> = {}) {
  return render(
    <SalaGroupFeed
      groupId="g1"
      currentUserId={ME}
      initialPosts={[post('p1'), post('p2', ME, 'yo'), post('p3', 'u-bea', 'bea')]}
      initialCursor={null}
      {...props}
    />
  )
}

const article = (id: string) => document.querySelector<HTMLElement>(`[data-sala-post="${id}"]`)!
const ids = () => [...document.querySelectorAll('[data-sala-post]')].map((a) => a.getAttribute('data-sala-post'))
const status = () => document.querySelector('[data-sala-wall-status]')!.textContent

beforeEach(() => {
  for (const fn of Object.values(client)) fn.mockReset()
  rt.handlers = {}
  rt.filters = {}
  rt.removed.mockReset()
})

describe('SalaGroupFeed (G4): el muro', () => {
  it('`h2`, campo con etiqueta y contador, `ol` de `article` con autor enlazado y `time datetime`', () => {
    renderFeed()
    const h2 = screen.getByRole('heading', { level: 2, name: 'groups.sala.wallTitle' })
    const textarea = screen.getByLabelText('groups.sala.postLabel')
    expect(textarea.getAttribute('maxlength')).toBe('1000')
    expect(screen.getByText('diary.chars(0|1000)')).toBeTruthy()
    const list = screen.getByRole('list', { name: 'groups.sala.wallTitle' })
    expect(list.tagName).toBe('OL')
    expect(ids()).toEqual(['p1', 'p2', 'p3'])
    const first = article('p1')
    expect(first.tagName).toBe('ARTICLE')
    expect(within(first).getByRole('link', { name: '@ana' }).getAttribute('href')).toBe('/profile/ana')
    expect(first.querySelector('time')!.getAttribute('datetime')).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/)
    expect(document.getElementById(first.getAttribute('aria-labelledby')!)!.textContent).toContain('@ana')
    expect(h2.getAttribute('tabindex')).toBe('-1')
  })

  it('la tuya se borra; la de otro se denuncia; el dueño también borra las de otros', () => {
    const { unmount } = renderFeed()
    expect(within(article('p2')).getByRole('button', { name: 'moderation.deletePost' })).toBeTruthy()
    expect(within(article('p2')).queryByText(/report/)).toBeNull()
    expect(within(article('p1')).queryByRole('button', { name: /moderation.delete/ })).toBeNull()
    expect(within(article('p1')).getByText('report ana').getAttribute('data-skin')).toBe('sala')
    unmount()
    renderFeed({ isOwner: true })
    expect(within(article('p1')).getByRole('button', { name: 'moderation.deleteOthersPost(ana)' })).toBeTruthy()
    expect(within(article('p1')).getByText('report ana')).toBeTruthy()
  })

  it('sin publicaciones: «Sé el primero» y sin lista; sin cursor no hay «Ver anteriores»', () => {
    renderFeed({ initialPosts: [] })
    expect(screen.getByText('groups.beFirst')).toBeTruthy()
    expect(screen.queryByRole('list')).toBeNull()
    expect(screen.queryByRole('button', { name: 'groups.sala.olderPosts' })).toBeNull()
  })
})

describe('SalaGroupFeed (G4): publicar', () => {
  it('vacío no se envía: el campo dice por qué', async () => {
    renderFeed()
    fireEvent.click(screen.getByRole('button', { name: 'groups.publish' }))
    await waitFor(() => expect(screen.getByLabelText('groups.sala.postLabel').getAttribute('aria-invalid')).toBe('true'))
    expect(screen.getByText('groups.sala.postEmpty')).toBeTruthy()
    expect(client.createGroupPost).not.toHaveBeenCalled()
  })

  it('publica el texto recortado, la pone arriba sin esperar al tiempo real, vacía el campo y lo anuncia', async () => {
    client.createGroupPost.mockResolvedValue({ id: 'nueva' })
    client.fetchGroupPost.mockResolvedValue(post('nueva', ME, 'yo', 0))
    renderFeed()
    const textarea = screen.getByLabelText('groups.sala.postLabel') as HTMLTextAreaElement
    fireEvent.change(textarea, { target: { value: '  hola  ' } })
    fireEvent.click(screen.getByRole('button', { name: 'groups.publish' }))
    await waitFor(() => expect(ids()[0]).toBe('nueva'))
    expect(client.createGroupPost).toHaveBeenCalledWith('g1', 'hola')
    expect(client.fetchGroupPost).toHaveBeenCalledWith('g1', 'nueva')
    expect(textarea.value).toBe('')
    expect(status()).toBe('groups.sala.posted')
  })

  it('si falla, el error en un `alert` y el texto se queda', async () => {
    client.createGroupPost.mockRejectedValue(new Error('500'))
    renderFeed()
    const textarea = screen.getByLabelText('groups.sala.postLabel') as HTMLTextAreaElement
    fireEvent.change(textarea, { target: { value: 'hola' } })
    fireEvent.click(screen.getByRole('button', { name: 'groups.publish' }))
    await waitFor(() => expect(screen.getAllByRole('alert').some((a) => a.textContent === 'groups.sala.wallError')).toBe(true))
    expect(textarea.value).toBe('hola')
  })
})

describe('SalaGroupFeed (G4): borrar (B12)', () => {
  async function deleteThrough(id: string, name: string) {
    fireEvent.click(within(article(id)).getByRole('button', { name }))
    const dialog = await screen.findByRole('alertdialog')
    fireEvent.click(within(dialog).getByRole('button', { name: 'moderation.delete' }))
    return dialog
  }

  it('confirma, borra y el foco va a la siguiente publicación', async () => {
    client.deleteGroupPost.mockResolvedValue(undefined)
    renderFeed({ isOwner: true })
    await deleteThrough('p2', 'moderation.deletePost')
    await waitFor(() => expect(ids()).toEqual(['p1', 'p3']))
    expect(client.deleteGroupPost).toHaveBeenCalledWith('g1', 'p2')
    await waitFor(() => expect(document.activeElement).toBe(article('p3')))
    expect(status()).toBe('groups.sala.postDeleted')
  })

  it('la última: el foco va a la anterior; la única: al `h2`', async () => {
    client.deleteGroupPost.mockResolvedValue(undefined)
    const { unmount } = renderFeed({ isOwner: true })
    await deleteThrough('p3', 'moderation.deleteOthersPost(bea)')
    await waitFor(() => expect(document.activeElement).toBe(article('p2')))
    unmount()
    renderFeed({ initialPosts: [post('solo', ME, 'yo')] })
    await deleteThrough('solo', 'moderation.deletePost')
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('heading', { level: 2 })))
  })

  it('si falla, el error dentro del diálogo y la publicación se queda', async () => {
    client.deleteGroupPost.mockRejectedValue(new Error('500'))
    renderFeed()
    const dialog = await deleteThrough('p2', 'moderation.deletePost')
    await waitFor(() => expect(within(dialog).getByText('moderation.deletePostError')).toBeTruthy())
    expect(ids()).toEqual(['p1', 'p2', 'p3'])
  })
})

describe('SalaGroupFeed (G4): tiempo real (B13, Q10)', () => {
  it('escucha altas del grupo y bajas; las de otros esperan tras «Ver N publicaciones nuevas»', async () => {
    client.fetchGroupPost.mockImplementation(async (_g: string, id: string) => post(id, 'u-carla', 'carla', 0))
    renderFeed()
    expect(rt.filters.INSERT).toBe('group_id=eq.g1')
    await act(async () => {
      await rt.handlers.INSERT({ new: { id: 'n1' } })
      await rt.handlers.INSERT({ new: { id: 'n2' } })
      await rt.handlers.INSERT({ new: { id: 'n2' } })
    })
    expect(ids()).toEqual(['p1', 'p2', 'p3'])
    const more = screen.getByRole('button', { name: 'groups.sala.newPosts(2)' })
    fireEvent.click(more)
    await waitFor(() => expect(ids()).toEqual(['n2', 'n1', 'p1', 'p2', 'p3']))
    await waitFor(() => expect(document.activeElement).toBe(article('n2')))
    expect(screen.queryByRole('button', { name: /newPosts/ })).toBeNull()
  })

  it('las tuyas entran solas; las que no se pueden ver (bloqueo) no entran', async () => {
    client.fetchGroupPost.mockImplementation(async (_g: string, id: string) => {
      if (id === 'bloq') throw new Error('404')
      return post(id, ME, 'yo', 0)
    })
    renderFeed()
    await act(async () => {
      await rt.handlers.INSERT({ new: { id: 'mia' } })
      await rt.handlers.INSERT({ new: { id: 'bloq' } })
    })
    expect(ids()).toEqual(['mia', 'p1', 'p2', 'p3'])
    expect(screen.queryByRole('button', { name: /newPosts/ })).toBeNull()
  })

  it('una baja la quita del muro y de las pendientes; si tenía el foco, pasa a la siguiente', async () => {
    client.fetchGroupPost.mockResolvedValue(post('n1', 'u-carla', 'carla', 0))
    renderFeed()
    await act(async () => {
      await rt.handlers.INSERT({ new: { id: 'n1' } })
    })
    article('p1').focus()
    act(() => {
      rt.handlers.DELETE({ old: { id: 'p1' } })
      rt.handlers.DELETE({ old: { id: 'n1' } })
      rt.handlers.DELETE({ old: { id: 'de-otro-grupo' } })
    })
    expect(ids()).toEqual(['p2', 'p3'])
    expect(document.activeElement).toBe(article('p2'))
    expect(screen.queryByRole('button', { name: /newPosts/ })).toBeNull()
  })
})

describe('SalaGroupFeed (G4): «Ver anteriores» (B14)', () => {
  it('pide las anteriores al cursor, las añade, lleva el foco a la primera nueva y lo anuncia', async () => {
    client.fetchOlderGroupPosts.mockResolvedValue({ posts: [post('o1', 'u-ana', 'ana', 90), post('o2', 'u-ana', 'ana', 95)], nextCursor: 'c2' })
    renderFeed({ initialCursor: 'c1' })
    fireEvent.click(screen.getByRole('button', { name: 'groups.sala.olderPosts' }))
    await waitFor(() => expect(ids()).toEqual(['p1', 'p2', 'p3', 'o1', 'o2']))
    expect(client.fetchOlderGroupPosts).toHaveBeenCalledWith('g1', 'c1')
    await waitFor(() => expect(document.activeElement).toBe(article('o1')))
    expect(status()).toBe('groups.sala.olderLoaded(2)')

    client.fetchOlderGroupPosts.mockResolvedValue({ posts: [post('o3', 'u-ana', 'ana', 99)], nextCursor: null })
    fireEvent.click(screen.getByRole('button', { name: 'groups.sala.olderPosts' }))
    await waitFor(() => expect(ids()).toContain('o3'))
    expect(client.fetchOlderGroupPosts).toHaveBeenLastCalledWith('g1', 'c2')
    expect(screen.queryByRole('button', { name: 'groups.sala.olderPosts' })).toBeNull()
  })

  it('si falla, el error en un `alert` y el botón se queda para reintentar', async () => {
    client.fetchOlderGroupPosts.mockRejectedValue(new Error('500'))
    renderFeed({ initialCursor: 'c1' })
    fireEvent.click(screen.getByRole('button', { name: 'groups.sala.olderPosts' }))
    await waitFor(() => expect(screen.getAllByRole('alert').some((a) => a.textContent === 'groups.sala.olderError')).toBe(true))
    expect(screen.getByRole('button', { name: 'groups.sala.olderPosts' })).toBeTruthy()
    expect(ids()).toEqual(['p1', 'p2', 'p3'])
  })
})
