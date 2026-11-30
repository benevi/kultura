// ============================================================
// KULTURA — El QR de la invitación (fase 8.5 AM2, P3): se genera en el
// navegador, es una imagen con nombre, y su alternativa es el propio enlace,
// a la vista y con «Copiar enlace», que lo anuncia (o dice que no pudo).
// ============================================================

import { act, fireEvent, render, screen } from '@testing-library/react'
import { describe, it, expect, vi, afterEach } from 'vitest'
import { encode } from 'uqr'

vi.mock('next-intl', () => ({
  useTranslations: (ns?: string) => (key: string) => `${ns}.${key}`,
  useLocale: () => 'es',
}))

import { SalaInviteQrDialog, qrPath } from '@/components/friends/sala/SalaInviteQrDialog'

const URL_ = 'https://kultura.test/es/u/ana?ref=ana&inv=1767225600.abcdef'

afterEach(() => vi.restoreAllMocks())

describe('qrPath', () => {
  it('un cuadrado por módulo negro, con cuatro de margen', () => {
    const { data } = encode(URL_, { ecc: 'M', border: 0 })
    const dark = data.flat().filter(Boolean).length
    const { size, d } = qrPath(URL_)
    expect(size).toBe(data.length + 8)
    expect(d.match(/M/g)).toHaveLength(dark)
    // La esquina de arriba a la izquierda (patrón de posición) empieza tras el margen.
    expect(d.startsWith('M4 4h1v1h-1z')).toBe(true)
  })
})

describe('SalaInviteQrDialog', () => {
  it('el QR es una imagen con nombre y el enlace está a la vista, de solo lectura', () => {
    render(<SalaInviteQrDialog open onClose={() => {}} url={URL_} />)
    expect(screen.getByRole('dialog', { name: 'friends.sala.qrTitle' })).toBeTruthy()
    expect(screen.getByRole('img', { name: 'friends.sala.qrImageLabel' })).toBeTruthy()
    const campo = screen.getByRole('textbox', { name: 'friends.sala.linkLabel' })
    expect(campo).toHaveValue(URL_)
    expect(campo).toHaveAttribute('readonly')
  })

  it('«Copiar enlace» lo copia y lo anuncia', async () => {
    const writeText = vi.fn(async () => {})
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
    render(<SalaInviteQrDialog open onClose={() => {}} url={URL_} />)
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'friends.sala.copyLink' }))
    })
    expect(writeText).toHaveBeenCalledWith(URL_)
    expect(screen.getByRole('status').textContent).toBe('invite.copied')
  })

  it('si no se puede copiar, lo dice y deja el enlace seleccionado', async () => {
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: vi.fn(async () => { throw new Error('denied') }) },
      configurable: true,
    })
    render(<SalaInviteQrDialog open onClose={() => {}} url={URL_} />)
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'friends.sala.copyLink' }))
    })
    expect(screen.getByRole('status').textContent).toBe('friends.sala.copyLinkError')
    expect(document.activeElement).toBe(screen.getByRole('textbox', { name: 'friends.sala.linkLabel' }))
  })
})
