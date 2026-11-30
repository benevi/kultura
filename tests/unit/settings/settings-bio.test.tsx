// ============================================================
// KULTURA — Ajustes: la bio (fase 8.5 A0)
//
// Antes la bio solo se editaba en el perfil viejo; con `SALA_PERFIL` «Editar
// perfil» lleva a Ajustes, así que aquí tiene que poder cambiarse. Mismo tope
// que `PATCH /api/settings` (`BIO_MAX_LENGTH`), contador ligado al campo y
// error anunciado con el foco en el campo.
// ============================================================

import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { BIO_MAX_LENGTH } from '@/lib/settings/errors'

vi.mock('next-intl', () => ({
  useTranslations: () => (key: string, values?: Record<string, unknown>) =>
    values ? `${key}:${JSON.stringify(values)}` : key,
  useLocale: () => 'es',
}))

const mockRefresh = vi.fn()
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), refresh: mockRefresh }),
  usePathname: () => '/es/settings',
}))

const mockToast = vi.fn()
vi.mock('@/components/ui/ToastProvider', () => ({
  useToastContext: () => ({ show: mockToast, dismiss: vi.fn() }),
}))

vi.mock('next/link', () => ({
  default: ({ children, href }: { children: React.ReactNode; href: string }) => <a href={href}>{children}</a>,
}))

vi.mock('@/lib/supabase/client', () => ({
  createClient: () => ({ auth: { signOut: vi.fn() } }),
}))

import { SettingsForm } from '@/app/[locale]/(app)/settings/SettingsForm'

const PROPS = {
  initialUsername: 'testuser',
  initialAvatarColor: 'blue',
  initialAvatarIcon: null,
  initialLocale: 'es',
  userEmail: 'test@example.com',
}

const count = (n: number) => `bioCount:${JSON.stringify({ count: n, max: BIO_MAX_LENGTH })}`
const tooLong = `bioTooLong:${JSON.stringify({ max: BIO_MAX_LENGTH })}`

function patchBodies(): Record<string, unknown>[] {
  const calls = (global.fetch as ReturnType<typeof vi.fn>).mock.calls
  return calls
    .filter(([url, init]) => url === '/api/settings' && init?.method === 'PATCH')
    .map(([, init]) => JSON.parse(init.body as string))
}

const bioField = () => screen.getByLabelText('bio') as HTMLTextAreaElement

describe('Ajustes › bio (A0)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    global.fetch = vi.fn().mockResolvedValue(new Response(JSON.stringify({ data: null }), { status: 200 }))
  })

  it('enseña la bio guardada, con el tope de la API, la ayuda y el contador ligados al campo', () => {
    render(<SettingsForm {...PROPS} initialBio="Cine coreano y manga" />)
    const field = bioField()
    expect(field.tagName).toBe('TEXTAREA')
    expect(field).toHaveValue('Cine coreano y manga')
    expect(field).toHaveAttribute('maxLength', String(BIO_MAX_LENGTH))
    expect(field).toHaveAccessibleDescription(`${count(20)} bioHint`)
  })

  it('sin bio: campo vacío y contador a cero', () => {
    render(<SettingsForm {...PROPS} />)
    expect(bioField()).toHaveValue('')
    expect(screen.getByText(count(0))).toBeInTheDocument()
  })

  it('cambiarla y guardar la envía recortada', async () => {
    render(<SettingsForm {...PROPS} initialBio="vieja" />)
    fireEvent.change(bioField(), { target: { value: '  Leo de todo  ' } })
    fireEvent.click(screen.getByText('save'))
    await waitFor(() => expect(patchBodies()).toHaveLength(1))
    expect(patchBodies()[0]).toMatchObject({ bio: 'Leo de todo' })
    expect(mockToast).toHaveBeenCalledWith({ message: 'saved', type: 'success' })
  })

  it('vaciarla la borra (null)', async () => {
    render(<SettingsForm {...PROPS} initialBio="algo" />)
    fireEvent.change(bioField(), { target: { value: '   ' } })
    fireEvent.click(screen.getByText('save'))
    await waitFor(() => expect(patchBodies()).toHaveLength(1))
    expect(patchBodies()[0]).toHaveProperty('bio', null)
  })

  it('sin tocarla no se envía (solo espacios alrededor tampoco cuenta como cambio)', async () => {
    render(<SettingsForm {...PROPS} initialBio="igual" />)
    fireEvent.change(bioField(), { target: { value: 'igual ' } })
    fireEvent.click(screen.getByText('save'))
    await waitFor(() => expect(patchBodies()).toHaveLength(1))
    expect(patchBodies()[0]).not.toHaveProperty('bio')
  })

  it('al llegar al tope el contador se anuncia (antes, no: cada tecla sería ruido)', () => {
    render(<SettingsForm {...PROPS} />)
    const live = () => document.querySelector('[aria-live="polite"].sr-only')!
    fireEvent.change(bioField(), { target: { value: 'a'.repeat(BIO_MAX_LENGTH - 1) } })
    expect(live()).toHaveTextContent('')
    fireEvent.change(bioField(), { target: { value: 'a'.repeat(BIO_MAX_LENGTH) } })
    expect(live()).toHaveTextContent(count(BIO_MAX_LENGTH))
  })

  it('más larga que el tope (p. ej. un valor viejo): error anunciado, foco al campo y nada se envía', () => {
    render(<SettingsForm {...PROPS} initialBio={'b'.repeat(BIO_MAX_LENGTH + 5)} />)
    fireEvent.click(screen.getByText('save'))
    expect(global.fetch).not.toHaveBeenCalled()
    const field = bioField()
    expect(screen.getByRole('alert')).toHaveTextContent(tooLong)
    expect(field).toHaveAttribute('aria-invalid', 'true')
    expect(field).toHaveAccessibleDescription(`${count(BIO_MAX_LENGTH + 5)} ${tooLong}`)
    expect(document.activeElement).toBe(field)
    // Al corregirla, el error se va.
    fireEvent.change(field, { target: { value: 'corta' } })
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('si la API la rechaza (invalid_input en bio), el error va al campo, no a un toast', async () => {
    global.fetch = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ error: { code: 'invalid_input', field: 'bio' } }), { status: 400 })
    )
    render(<SettingsForm {...PROPS} />)
    fireEvent.change(bioField(), { target: { value: 'nueva' } })
    fireEvent.click(screen.getByText('save'))
    expect(await screen.findByRole('alert')).toHaveTextContent(tooLong)
    expect(document.activeElement).toBe(bioField())
    expect(mockToast).not.toHaveBeenCalled()
  })
})
