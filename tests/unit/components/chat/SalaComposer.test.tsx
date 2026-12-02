// ============================================================
// KULTURA — `SalaComposer` (fase 8.5 C5, [Q5], [Q8], C17): varias líneas,
// etiqueta para el lector, Enter envía en escritorio y salta en pantalla
// táctil, contador desde 1800 y la causa si ya no se puede escribir.
// ============================================================

import { useState } from 'react'
import { fireEvent, render, screen } from '@testing-library/react'
import { describe, it, expect, vi, afterEach } from 'vitest'

vi.mock('next-intl', () => ({
  useTranslations: (ns?: string) => (key: string, v?: Record<string, unknown>) =>
    `${ns}.${key}${v ? `(${Object.values(v).join('|')})` : ''}`,
}))

import { SalaComposer, type SalaComposerProps } from '@/components/chat/sala/SalaComposer'

const realMatchMedia = window.matchMedia

function pointer(coarse: boolean) {
  window.matchMedia = ((query: string) => ({
    matches: coarse && query.includes('coarse'),
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  })) as unknown as typeof window.matchMedia
}

afterEach(() => {
  window.matchMedia = realMatchMedia
})

function Composer(props: Partial<SalaComposerProps> & { initial?: string }) {
  const [text, setText] = useState(props.initial ?? '')
  return (
    <SalaComposer
      canSend
      otherUsername="lucia_lee"
      text={text}
      onTextChange={setText}
      onSend={props.onSend ?? (() => true)}
      {...props}
    />
  )
}

const field = () => screen.getByRole('textbox', { name: 'chat.sala.messageFor(lucia_lee)' })

describe('SalaComposer (C5)', () => {
  it('un campo de varias líneas con etiqueta para el lector; el placeholder dice lo mismo', () => {
    pointer(false)
    render(<Composer />)
    const box = field()
    expect(box.tagName).toBe('TEXTAREA')
    expect(box.getAttribute('placeholder')).toBe('chat.sala.messageFor(lucia_lee)')
    expect(document.querySelector('label')?.className).toContain('sr-only')
    expect(box.getAttribute('maxlength')).toBe('2000')
    expect(screen.getByRole('button', { name: 'chat.send' })).toBeTruthy()
  })

  it('escritorio: Enter envía; Mayús+Enter no (salta de línea)', () => {
    pointer(false)
    const onSend = vi.fn(() => true)
    render(<Composer onSend={onSend} initial="hola" />)
    expect(field().getAttribute('enterkeyhint')).toBe('send')
    fireEvent.keyDown(field(), { key: 'Enter', shiftKey: true })
    expect(onSend).not.toHaveBeenCalled()
    fireEvent.keyDown(field(), { key: 'Enter' })
    expect(onSend).toHaveBeenCalledTimes(1)
  })

  it('mientras se compone con un método de entrada, Enter no envía', () => {
    pointer(false)
    const onSend = vi.fn(() => true)
    render(<Composer onSend={onSend} initial="か" />)
    fireEvent.keyDown(field(), { key: 'Enter', isComposing: true })
    expect(onSend).not.toHaveBeenCalled()
  })

  it('pantalla táctil: Enter salta de línea; se envía con el botón', () => {
    pointer(true)
    const onSend = vi.fn(() => true)
    render(<Composer onSend={onSend} initial="hola" />)
    expect(field().getAttribute('enterkeyhint')).toBe('enter')
    fireEvent.keyDown(field(), { key: 'Enter' })
    expect(onSend).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'chat.send' }))
    expect(onSend).toHaveBeenCalledTimes(1)
  })

  it('sin texto, el botón de enviar está apagado', () => {
    pointer(false)
    render(<Composer initial="   " />)
    expect((screen.getByRole('button', { name: 'chat.send' }) as HTMLButtonElement).disabled).toBe(true)
  })

  it('contador a la vista desde 1800 y unido al campo; al tope se anuncia', () => {
    pointer(false)
    const { unmount } = render(<Composer initial={'a'.repeat(1799)} />)
    expect(document.querySelector('[data-sala-chat-counter]')).toBeNull()
    expect(field().getAttribute('aria-describedby')).toBeNull()
    fireEvent.change(field(), { target: { value: 'a'.repeat(1800) } })
    const counter = document.querySelector('[data-sala-chat-counter]') as HTMLElement
    expect(counter.textContent).toBe('chat.sala.counter(1800|2000)')
    expect(field().getAttribute('aria-describedby')).toBe(counter.id)
    expect(document.querySelector('[data-sala-chat-counter-live]')?.textContent).toBe('')
    fireEvent.change(field(), { target: { value: 'a'.repeat(2000) } })
    expect(document.querySelector('[data-sala-chat-counter-live]')?.textContent).toBe('chat.sala.maxReached(2000)')
    unmount()
  })

  it('si ya no se puede escribir, la causa en su sitio ([Q8])', () => {
    pointer(false)
    const { unmount } = render(<Composer canSend={false} />)
    expect(screen.queryByRole('textbox')).toBeNull()
    expect(screen.getByRole('status').textContent).toContain('chat.sala.cannotWrite')
    unmount()
    render(<Composer canSend={false} otherUsername={null} />)
    expect(screen.getByRole('status').textContent).toContain('chat.sala.cannotWriteLeft')
  })
})
