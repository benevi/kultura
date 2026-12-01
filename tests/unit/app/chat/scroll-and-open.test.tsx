// ============================================================
// KULTURA — Fase 8.5 C0c: la conversación no desplaza la página
// - el desplazamiento al final mueve la LISTA (scrollTo), nunca la ventana
//   (scrollIntoView movía también la página y escondía la cabecera);
// - un mensaje recibido no baja al final a quien está leyendo arriba;
// - «Nueva conversación» navega con el router con idioma (antes
//   window.location.href sin idioma y recargando la app).
// ============================================================

import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { useScrollToBottom } from '@/app/[locale]/(app)/chat/[id]/_components/useScrollToBottom'

const mockPush = vi.fn()
vi.mock('next-intl', () => ({
  useTranslations: () => (key: string) => key,
  useLocale: () => 'es',
}))
vi.mock('@/i18n/navigation', () => ({
  Link: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>{children}</a>
  ),
  useRouter: () => ({ push: mockPush, refresh: vi.fn() }),
}))
vi.mock('@/components/ui/Avatar', () => ({ Avatar: () => <div /> }))

const mockOpen = vi.fn()
vi.mock('@/lib/chat/client', () => ({
  fetchConversations: () => Promise.resolve([]),
  openConversation: (id: string) => mockOpen(id),
}))

/** Lista con su marca del final, con medidas a mano (jsdom no maqueta). */
function mountList(metrics: { scrollHeight: number; scrollTop: number; clientHeight: number }) {
  const list = document.createElement('div')
  const bottom = document.createElement('div')
  list.appendChild(bottom)
  Object.defineProperty(list, 'scrollHeight', { value: metrics.scrollHeight, configurable: true })
  Object.defineProperty(list, 'clientHeight', { value: metrics.clientHeight, configurable: true })
  list.scrollTop = metrics.scrollTop
  list.scrollTo = vi.fn() as unknown as typeof list.scrollTo
  return { list, bottom }
}

describe('useScrollToBottom (C0c)', () => {
  beforeEach(() => {
    window.matchMedia = vi.fn().mockReturnValue({ matches: false }) as unknown as typeof window.matchMedia
    Element.prototype.scrollIntoView = vi.fn()
  })

  it('desplaza la lista hasta el final y no la ventana', () => {
    const { result } = renderHook(() => useScrollToBottom())
    const { list, bottom } = mountList({ scrollHeight: 2000, scrollTop: 0, clientHeight: 500 })
    ;(result.current.bottomRef as { current: HTMLDivElement | null }).current = bottom
    result.current.scrollToBottom()
    expect(list.scrollTo).toHaveBeenCalledWith({ top: 2000, behavior: 'smooth' })
    expect(Element.prototype.scrollIntoView).not.toHaveBeenCalled()
  })

  it('con movimiento reducido, sin animar', () => {
    window.matchMedia = vi.fn().mockReturnValue({ matches: true }) as unknown as typeof window.matchMedia
    const { result } = renderHook(() => useScrollToBottom())
    const { list, bottom } = mountList({ scrollHeight: 2000, scrollTop: 0, clientHeight: 500 })
    ;(result.current.bottomRef as { current: HTMLDivElement | null }).current = bottom
    result.current.scrollToBottom()
    expect(list.scrollTo).toHaveBeenCalledWith({ top: 2000, behavior: 'auto' })
  })

  it('sin scrollTo (jsdom, navegadores viejos): salta al final sin romper', () => {
    const { result } = renderHook(() => useScrollToBottom())
    const { list, bottom } = mountList({ scrollHeight: 2000, scrollTop: 0, clientHeight: 500 })
    ;(list as unknown as { scrollTo: unknown }).scrollTo = undefined
    ;(result.current.bottomRef as { current: HTMLDivElement | null }).current = bottom
    expect(() => result.current.scrollToBottom()).not.toThrow()
    expect(list.scrollTop).toBe(2000)
  })

  it('isNearBottom: al final sí; leyendo arriba no', () => {
    const { result } = renderHook(() => useScrollToBottom())
    const atEnd = mountList({ scrollHeight: 2000, scrollTop: 1450, clientHeight: 500 })
    ;(result.current.bottomRef as { current: HTMLDivElement | null }).current = atEnd.bottom
    expect(result.current.isNearBottom()).toBe(true)
    const above = mountList({ scrollHeight: 2000, scrollTop: 300, clientHeight: 500 })
    ;(result.current.bottomRef as { current: HTMLDivElement | null }).current = above.bottom
    expect(result.current.isNearBottom()).toBe(false)
  })
})

describe('ChatClient: abrir una conversación nueva (C0c)', () => {
  beforeEach(() => {
    mockPush.mockClear()
    mockOpen.mockReset()
  })

  it('navega con el router (con idioma, sin recargar)', async () => {
    mockOpen.mockResolvedValue({ conversationId: 'conv-1' })
    const { ChatClient } = await import('@/app/[locale]/(app)/chat/ChatClient')
    render(<ChatClient friends={[{ id: 'f1', username: 'lucia', avatar_color: '#000', avatar_initials: 'L' }]} />)
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /startChat/ }))
    })
    await act(async () => {
      fireEvent.click(screen.getByTestId('friend-picker-item'))
    })
    await waitFor(() => expect(mockPush).toHaveBeenCalledWith('/chat/conv-1'))
    expect(mockOpen).toHaveBeenCalledWith('f1')
  })
})
