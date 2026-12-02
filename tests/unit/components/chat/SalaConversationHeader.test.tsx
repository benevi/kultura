// ============================================================
// KULTURA — Cabecera de una conversación en «Sala» (fase 8.5 C3): `h1`
// «@nombre» y «Volver a mensajes» (C7); «Opciones» con `aria-expanded` que
// abre en el flujo ver perfil, denunciar, bloquear y salir; Bloquear y Salir
// con `SalaConfirmDialog` y el nombre; el bloqueo del servidor (C19, [Q3]).
// ============================================================

import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { describe, it, expect, vi, beforeEach } from 'vitest'

const actions = vi.hoisted(() => ({ blockUser: vi.fn(), leaveConversation: vi.fn() }))
const router = vi.hoisted(() => ({ push: vi.fn(), refresh: vi.fn() }))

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
    useRouter: () => router,
  }
})
vi.mock('next-intl', () => ({
  useTranslations: (ns?: string) => (key: string, v?: Record<string, unknown>) =>
    `${ns}.${key}${v ? `(${Object.values(v).join('|')})` : ''}`,
  useLocale: () => 'es',
}))
vi.mock('@/lib/social/actions', () => actions)
vi.mock('@/lib/logger', () => ({ createLogger: () => ({ error: vi.fn(), warn: vi.fn(), info: vi.fn() }) }))
vi.mock('@/components/social/ReportButton', () => ({
  ReportButton: (props: { contextLabel: string; skin?: string }) => (
    <button type="button" data-skin={props.skin}>
      report({props.contextLabel})
    </button>
  ),
}))

import { SalaConversationHeader } from '@/components/chat/sala/SalaConversationHeader'

const LUCIA = { id: 'u2', username: 'lucia_lee', avatar_color: 'purple', avatar_initials: 'LL' }

function renderHeader(props: Partial<React.ComponentProps<typeof SalaConversationHeader>> = {}) {
  const onBlocked = vi.fn()
  render(<SalaConversationHeader conversationId="c1" otherUser={LUCIA} blocked={false} onBlocked={onBlocked} {...props} />)
  return { onBlocked }
}

const toggle = () => screen.getByRole('button', { name: /^chat\.sala\.options/ })
const panel = () => document.querySelector('[data-sala-chat-options]') as HTMLElement

function openOptions() {
  const button = toggle()
  button.focus()
  fireEvent.click(button)
  return within(panel())
}

beforeEach(() => {
  actions.blockUser.mockReset()
  actions.leaveConversation.mockReset()
  router.push.mockReset()
})

describe('SalaConversationHeader (C3)', () => {
  it('`h1` «@nombre», «Volver a mensajes» con nombre y el avatar como adorno', () => {
    renderHeader()
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('@lucia_lee')
    expect(screen.getByRole('link', { name: 'chat.backToChats' }).getAttribute('href')).toBe('/chat')
    expect(screen.getByText('LL').closest('[aria-hidden="true"]')).toBeTruthy()
  })

  it('«Opciones» dice con quién y abre y cierra el panel (`aria-expanded`)', () => {
    renderHeader()
    const button = toggle()
    expect(button.getAttribute('aria-label')).toBe('chat.sala.optionsWith(lucia_lee)')
    expect(button.textContent).toContain('chat.sala.options')
    expect(button.getAttribute('aria-expanded')).toBe('false')
    expect(panel().hidden).toBe(true)
    expect(button.getAttribute('aria-controls')).toBe(panel().id)
    fireEvent.click(button)
    expect(button.getAttribute('aria-expanded')).toBe('true')
    expect(panel().hidden).toBe(false)
    fireEvent.click(button)
    expect(panel().hidden).toBe(true)
  })

  it('en el panel: ver su perfil (aparte del `h1`), denunciar de «Sala», bloquear y salir', () => {
    renderHeader()
    const p = openOptions()
    expect(p.getByRole('link', { name: 'chat.sala.viewProfile(lucia_lee)' }).getAttribute('href')).toBe('/profile/lucia_lee')
    expect(p.getByRole('button', { name: 'report(lucia_lee)' }).getAttribute('data-skin')).toBe('sala')
    expect(p.getByRole('button', { name: 'chat.sala.block(lucia_lee)' })).toBeTruthy()
    expect(p.getByRole('button', { name: 'chat.sala.leave' })).toBeTruthy()
  })

  it('Escape en el panel lo cierra y devuelve el foco a «Opciones»', () => {
    renderHeader()
    const p = openOptions()
    const leave = p.getByRole('button', { name: 'chat.sala.leave' })
    leave.focus()
    fireEvent.keyDown(leave, { key: 'Escape' })
    expect(panel().hidden).toBe(true)
    expect(document.activeElement).toBe(toggle())
  })

  it('bloquear pregunta con el nombre; al confirmar bloquea, lo anuncia, deja de ofrecerlo y dice dónde desbloquear', async () => {
    actions.blockUser.mockResolvedValue(undefined)
    const { onBlocked } = renderHeader()
    fireEvent.click(openOptions().getByRole('button', { name: 'chat.sala.block(lucia_lee)' }))
    const dialog = await screen.findByRole('alertdialog', { name: 'chat.sala.blockTitle(lucia_lee)' })
    expect(within(dialog).getByText('moderation.blockConfirmBody')).toBeTruthy()
    fireEvent.click(within(dialog).getByRole('button', { name: 'moderation.block' }))
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
    expect(actions.blockUser).toHaveBeenCalledWith('u2')
    expect(onBlocked).toHaveBeenCalledTimes(1)
    const live = document.querySelector('[data-sala-chat-header-live]') as HTMLElement
    expect(live.getAttribute('role')).toBe('status')
    expect(live.textContent).toBe('chat.sala.blockedNotice(lucia_lee)')
    expect(within(panel()).queryByRole('button', { name: /chat\.sala\.block\(/ })).toBeNull()
    expect(within(panel()).getByRole('link', { name: 'chat.sala.unblockInFriends' }).getAttribute('href')).toBe('/friends')
  })

  it('si bloquear falla, el error se queda en el diálogo y no bloquea', async () => {
    actions.blockUser.mockRejectedValue(new Error('red'))
    const { onBlocked } = renderHeader()
    fireEvent.click(openOptions().getByRole('button', { name: 'chat.sala.block(lucia_lee)' }))
    const dialog = await screen.findByRole('alertdialog')
    fireEvent.click(within(dialog).getByRole('button', { name: 'moderation.block' }))
    await waitFor(() => expect(within(dialog).getByText('moderation.blockError')).toBeTruthy())
    expect(onBlocked).not.toHaveBeenCalled()
  })

  it('ya bloqueado desde el servidor: no ofrece «Bloquear» y dice dónde desbloquear ([Q3] a)', () => {
    renderHeader({ blocked: true })
    const p = openOptions()
    expect(p.queryByRole('button', { name: /chat\.sala\.block\(/ })).toBeNull()
    expect(p.getByText(/chat\.sala\.blockedNotice\(lucia_lee\)/)).toBeTruthy()
    expect(p.getByRole('link', { name: 'chat.sala.unblockInFriends' })).toBeTruthy()
    // Lo que ya estaba al llegar no se anuncia.
    expect((document.querySelector('[data-sala-chat-header-live]') as HTMLElement).textContent).toBe('')
  })

  it('salir pregunta con el nombre y, al confirmar, sale y vuelve a la lista', async () => {
    actions.leaveConversation.mockResolvedValue(undefined)
    renderHeader()
    fireEvent.click(openOptions().getByRole('button', { name: 'chat.sala.leave' }))
    const dialog = await screen.findByRole('alertdialog', { name: 'chat.sala.leaveTitle(lucia_lee)' })
    expect(within(dialog).getByText('chat.sala.leaveBody(lucia_lee)')).toBeTruthy()
    fireEvent.click(within(dialog).getByRole('button', { name: 'chat.sala.leave' }))
    await waitFor(() => expect(router.push).toHaveBeenCalledWith('/chat'))
    expect(actions.leaveConversation).toHaveBeenCalledWith('c1')
  })

  it('si salir falla, lo dice en el diálogo', async () => {
    actions.leaveConversation.mockRejectedValue(new Error('red'))
    renderHeader()
    fireEvent.click(openOptions().getByRole('button', { name: 'chat.sala.leave' }))
    const dialog = await screen.findByRole('alertdialog')
    fireEvent.click(within(dialog).getByRole('button', { name: 'chat.sala.leave' }))
    await waitFor(() => expect(within(dialog).getByText('chat.sala.leaveError')).toBeTruthy())
    expect(router.push).not.toHaveBeenCalled()
  })

  it('el otro salió: el `h1` lo dice y solo queda salir', async () => {
    renderHeader({ otherUser: null })
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('chat.sala.otherLeft')
    expect(toggle().getAttribute('aria-label')).toBeNull()
    const p = openOptions()
    expect(p.queryByRole('link')).toBeNull()
    expect(p.getAllByRole('button').map((b) => b.textContent)).toEqual(['chat.sala.leave'])
    fireEvent.click(p.getByRole('button', { name: 'chat.sala.leave' }))
    expect(await screen.findByRole('alertdialog', { name: 'chat.sala.leaveTitleLeft' })).toBeTruthy()
  })
})
