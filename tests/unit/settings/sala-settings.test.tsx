// ============================================================
// KULTURA — Ajustes en «Sala» (fase 8.5 A1, bandera SALA_AJUSTES)
//
// El armazón (un `h2` por sección, en el orden de [P8]), el Perfil con su
// «Guardar perfil» (solo lo que cambió, confirmación del nombre nuevo, errores
// del servidor en su campo, resultado en la sección), el aviso al salir con
// cambios, y lo que ya no espera a ningún botón: el idioma (guarda y cambia la
// URL, el pulsado es el de la URL: B2) y la visibilidad (B5).
// ============================================================

import { render, screen, fireEvent, waitFor, within } from '@testing-library/react'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

vi.mock('next-intl', () => ({
  useTranslations: () => (key: string, values?: Record<string, unknown>) =>
    values ? `${key}:${JSON.stringify(values)}` : key,
  useLocale: () => 'es',
}))

const mockRefresh = vi.fn()
const mockPush = vi.fn()
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: mockPush, refresh: mockRefresh, replace: vi.fn() }),
  usePathname: () => '/es/settings',
}))

const mockIntlReplace = vi.fn()
vi.mock('@/i18n/navigation', () => ({
  useRouter: () => ({ replace: mockIntlReplace }),
  usePathname: () => '/settings',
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

import { SalaSettings, type SalaSettingsProps } from '@/components/settings/sala/SalaSettings'
import { leavingHref } from '@/components/settings/sala/useUnsavedGuard'
import { profilePatch } from '@/components/settings/sala/useSalaProfileForm'

const PROPS: SalaSettingsProps = {
  initialUsername: 'ana',
  initialBio: 'Cine coreano',
  initialAvatarColor: 'blue',
  initialAvatarIcon: null,
  // B2: guardado en inglés, pero la URL está en español.
  initialLocale: 'en',
  userEmail: 'ana@example.com',
  isDemo: false,
  emailConfirmed: false,
  initialLibraryVisibility: 'public',
  deletionRequestedAt: null,
  graceDays: 7,
  hasPassword: true,
  initialPlatforms: null,
  initialRatingScale: null,
  initialWeeklyEmail: null,
}

type Reply = { status: number; body: unknown }
let replies: Reply[] = []

function patchBodies(): Record<string, unknown>[] {
  return (global.fetch as ReturnType<typeof vi.fn>).mock.calls
    .filter(([url, init]) => url === '/api/settings' && init?.method === 'PATCH')
    .map(([, init]) => JSON.parse(init.body as string))
}

const notice = (area: string) => document.querySelector(`[data-sala-settings-notice="${area}"]`) as HTMLElement

beforeEach(() => {
  vi.clearAllMocks()
  replies = []
  global.fetch = vi.fn().mockImplementation(async () => {
    const r = replies.shift() ?? { status: 200, body: { data: null } }
    return new Response(JSON.stringify(r.body), { status: r.status })
  })
})

describe('Ajustes en «Sala»: armazón', () => {
  it('un h1 y un h2 por sección, en el orden acordado', () => {
    render(<SalaSettings {...PROPS} initialPlatforms={{ services: [8], region: 'ES' }} />)
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('title')
    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual([
      'profile',
      'sala.sections.account',
      'preferences',
      'sala.sections.platforms',
      'privacy',
      'sala.sections.data',
      'deleteAccount',
    ])
    // Cada sección con su nombre (región).
    expect(screen.getByRole('region', { name: 'profile' })).toBeInTheDocument()
  })

  it('sin visibilidad (demo o sin migración) no hay Privacidad', () => {
    render(<SalaSettings {...PROPS} initialLibraryVisibility={null} />)
    expect(screen.queryByRole('heading', { level: 2, name: 'privacy' })).toBeNull()
  })

  it('borrado programado: aviso con «Cancelar el borrado» y el resultado en su región, no en un toast (B9)', async () => {
    render(<SalaSettings {...PROPS} deletionRequestedAt="2026-11-20T10:00:00Z" />)
    fireEvent.click(screen.getByRole('button', { name: 'cancelDeletion' }))
    await waitFor(() => expect(notice('deletion')).toHaveTextContent('deletionCancelled'))
    expect(notice('deletion')).toHaveAttribute('role', 'status')
    expect(mockToast).not.toHaveBeenCalled()
    expect(screen.queryByRole('button', { name: 'cancelDeletion' })).toBeNull()
  })
})

describe('Ajustes en «Sala»: Perfil', () => {
  it('«Guardar perfil» manda solo lo que cambió y deja el resultado en la sección', async () => {
    render(<SalaSettings {...PROPS} />)
    fireEvent.change(screen.getByLabelText('bio'), { target: { value: '  Leo de todo  ' } })
    fireEvent.click(screen.getByRole('button', { name: 'sala.saveProfile' }))
    await waitFor(() => expect(notice('profile')).toHaveTextContent('sala.profileSaved'))
    expect(patchBodies()).toEqual([{ bio: 'Leo de todo' }])
    expect(mockToast).not.toHaveBeenCalled()
    expect(mockRefresh).toHaveBeenCalled()
  })

  it('sin cambios no envía nada', () => {
    render(<SalaSettings {...PROPS} />)
    fireEvent.click(screen.getByRole('button', { name: 'sala.saveProfile' }))
    expect(notice('profile')).toHaveTextContent('sala.noChanges')
    expect(patchBodies()).toEqual([])
  })

  it('color y personaje: radios con nombre, y se guardan', async () => {
    render(<SalaSettings {...PROPS} />)
    const colors = screen.getByRole('group', { name: 'sala.avatarColor' })
    expect(within(colors).getByRole('radio', { name: 'avatarColors.blue' })).toBeChecked()
    fireEvent.click(within(colors).getByRole('radio', { name: 'avatarColors.red' }))
    const icons = screen.getByRole('group', { name: 'avatarIcon' })
    expect(within(icons).getByRole('radio', { name: 'avatarIconNone' })).toBeChecked()
    fireEvent.click(within(icons).getByRole('radio', { name: 'avatarIcons.fox' }))
    fireEvent.click(screen.getByRole('button', { name: 'sala.saveProfile' }))
    await waitFor(() => expect(patchBodies()).toEqual([{ avatar_color: 'red', avatar_icon: 'fox' }]))
  })

  it('un nombre nuevo pide confirmar «Cambiar a @nuevo» antes de guardar (B8)', async () => {
    render(<SalaSettings {...PROPS} />)
    fireEvent.change(screen.getByLabelText('username'), { target: { value: 'ana_k' } })
    fireEvent.click(screen.getByRole('button', { name: 'sala.saveProfile' }))
    const dialog = await screen.findByRole('alertdialog')
    expect(dialog).toHaveTextContent('sala.renameMessage:{"current":"ana"}')
    expect(patchBodies()).toEqual([])
    fireEvent.click(within(dialog).getByRole('button', { name: 'sala.renameConfirm:{"username":"ana_k"}' }))
    await waitFor(() => expect(patchBodies()).toEqual([{ username: 'ana_k' }]))
  })

  it('mantener el nombre no guarda nada', async () => {
    render(<SalaSettings {...PROPS} />)
    fireEvent.change(screen.getByLabelText('username'), { target: { value: 'ana_k' } })
    fireEvent.click(screen.getByRole('button', { name: 'sala.saveProfile' }))
    const dialog = await screen.findByRole('alertdialog')
    fireEvent.click(within(dialog).getByRole('button', { name: 'sala.renameCancel:{"current":"ana"}' }))
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
    expect(patchBodies()).toEqual([])
  })

  it('nombre no válido: error en el campo, sin diálogo ni envío', () => {
    render(<SalaSettings {...PROPS} />)
    const field = screen.getByLabelText('username')
    fireEvent.change(field, { target: { value: 'a!' } })
    fireEvent.click(screen.getByRole('button', { name: 'sala.saveProfile' }))
    expect(field).toHaveAttribute('aria-invalid', 'true')
    expect(screen.queryByRole('alertdialog')).toBeNull()
    expect(patchBodies()).toEqual([])
  })

  it('nombre cogido: el error del servidor va al campo', async () => {
    replies = [{ status: 409, body: { error: { code: 'conflict', message: 'username_taken' } } }]
    render(<SalaSettings {...PROPS} />)
    const field = screen.getByLabelText('username')
    fireEvent.change(field, { target: { value: 'lucia_lee' } })
    fireEvent.click(screen.getByRole('button', { name: 'sala.saveProfile' }))
    fireEvent.click(await screen.findByRole('button', { name: 'sala.renameConfirm:{"username":"lucia_lee"}' }))
    await waitFor(() => expect(field).toHaveAttribute('aria-invalid', 'true'))
    expect(field).toHaveAccessibleDescription(expect.stringContaining('errorUsernameExists'))
  })

  it('un fallo general se queda en la sección', async () => {
    replies = [{ status: 500, body: { error: { code: 'internal' } } }]
    render(<SalaSettings {...PROPS} />)
    fireEvent.change(screen.getByLabelText('bio'), { target: { value: 'Otra' } })
    fireEvent.click(screen.getByRole('button', { name: 'sala.saveProfile' }))
    await waitFor(() => expect(notice('profile')).toHaveTextContent('errorSave'))
  })
})

describe('Ajustes en «Sala»: aviso al salir con el perfil sin guardar (B5)', () => {
  it('un enlace de la app se para y pregunta; «Salir sin guardar» navega', async () => {
    render(
      <>
        <a href="/es/home">home</a>
        <SalaSettings {...PROPS} />
      </>
    )
    fireEvent.change(screen.getByLabelText('bio'), { target: { value: 'Otra' } })
    fireEvent.click(screen.getByRole('link', { name: 'home' }))
    const dialog = await screen.findByRole('alertdialog')
    expect(dialog).toHaveTextContent('sala.unsavedTitle')
    expect(mockPush).not.toHaveBeenCalled()
    fireEvent.click(within(dialog).getByRole('button', { name: 'sala.unsavedLeave' }))
    expect(mockPush).toHaveBeenCalledWith('/es/home')
  })

  it('sin cambios, los enlaces no preguntan', () => {
    render(
      <>
        {/* jsdom no navega: el enlace se para solo para no avisar de eso. */}
        <a href="/es/home" onClick={(e) => e.preventDefault()}>
          home
        </a>
        <SalaSettings {...PROPS} />
      </>
    )
    fireEvent.click(screen.getByRole('link', { name: 'home' }))
    expect(screen.queryByRole('alertdialog')).toBeNull()
  })

  it('qué enlaces se paran', () => {
    const here = new URL('/es/settings', window.location.origin) as unknown as Location
    const click = (html: string, init: MouseEventInit = {}) => {
      const host = document.createElement('div')
      host.innerHTML = html
      const a = host.firstElementChild!
      const e = new MouseEvent('click', { bubbles: true, button: 0, ...init })
      Object.defineProperty(e, 'target', { value: a })
      return leavingHref(e, here)
    }
    expect(click('<a href="/es/home">x</a>')).toBe('/es/home')
    expect(click('<a href="/es/home">x</a>', { ctrlKey: true })).toBeNull()
    expect(click('<a href="/es/home" target="_blank">x</a>')).toBeNull()
    expect(click('<a href="/file.json" download>x</a>')).toBeNull()
    expect(click('<a href="https://example.com/">x</a>')).toBeNull()
    expect(click('<a href="/es/settings#settings-data">x</a>')).toBeNull()
  })
})

describe('Ajustes en «Sala»: lo que se guarda al momento', () => {
  it('idioma: pulsado el de la URL (B2); al cambiar guarda y cambia la URL', async () => {
    render(<SalaSettings {...PROPS} />)
    expect(screen.getByRole('button', { name: 'Español' })).toHaveAttribute('aria-pressed', 'true')
    fireEvent.click(screen.getByRole('button', { name: 'English' }))
    await waitFor(() => expect(mockIntlReplace).toHaveBeenCalledWith('/settings', { locale: 'en' }))
    expect(patchBodies()).toEqual([{ preferred_locale: 'en' }])
  })

  it('idioma con el perfil sin guardar: pregunta antes', async () => {
    render(<SalaSettings {...PROPS} />)
    fireEvent.change(screen.getByLabelText('bio'), { target: { value: 'Otra' } })
    fireEvent.click(screen.getByRole('button', { name: 'English' }))
    const dialog = await screen.findByRole('alertdialog')
    expect(patchBodies()).toEqual([])
    fireEvent.click(within(dialog).getByRole('button', { name: 'sala.unsavedLeave' }))
    await waitFor(() => expect(mockIntlReplace).toHaveBeenCalled())
    expect(patchBodies()).toEqual([{ preferred_locale: 'en' }])
  })

  it('visibilidad: se guarda al elegir y lo dice', async () => {
    render(<SalaSettings {...PROPS} />)
    fireEvent.click(screen.getByRole('radio', { name: /visibility\.private/ }))
    await waitFor(() => expect(notice('privacy')).toHaveTextContent('sala.visibilitySaved'))
    expect(patchBodies()).toEqual([{ library_visibility: 'private' }])
  })

  it('visibilidad: si falla, vuelve a la de antes', async () => {
    replies = [{ status: 500, body: { error: { code: 'internal' } } }]
    render(<SalaSettings {...PROPS} />)
    fireEvent.click(screen.getByRole('radio', { name: /visibility\.private/ }))
    await waitFor(() => expect(notice('privacy')).toHaveTextContent('sala.visibilityError'))
    expect(screen.getByRole('radio', { name: /visibility\.public/ })).toBeChecked()
  })
})

describe('profilePatch', () => {
  const saved = { username: 'ana', bio: 'Hola', avatarColor: 'blue' as const, avatarIcon: null }
  it('nada si nada cambió; bio vacía = null', () => {
    expect(profilePatch(saved, saved)).toEqual({})
    expect(profilePatch(saved, { ...saved, bio: '   ' })).toEqual({ bio: null })
    expect(profilePatch(saved, { ...saved, bio: ' Hola ' })).toEqual({})
  })
})

describe('Ajustes en «Sala» (A2): Preferencias, Plataformas y Privacidad', () => {
  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('el idioma es un grupo con nombre y ayuda; cada botón en su idioma', () => {
    render(<SalaSettings {...PROPS} />)
    const group = screen.getByRole('group', { name: 'language' })
    expect(group).toHaveAccessibleDescription('sala.languageHint')
    expect(within(group).getByRole('button', { name: 'English' })).toHaveAttribute('lang', 'en')
  })

  it('escala de notas: radios de «Sala», se guarda sola y lo dice', async () => {
    replies = [{ status: 200, body: { data: null } }]
    render(<SalaSettings {...PROPS} initialRatingScale="stars" />)
    const group = screen.getByRole('radiogroup', { name: 'ratingScale' })
    expect(within(group).getByRole('radio', { name: 'ratingScaleStars' })).toBeChecked()
    fireEvent.click(within(group).getByRole('radio', { name: 'ratingScaleTen' }))
    await waitFor(() => expect(notice('rating-scale')).toHaveTextContent('ratingScaleSaved'))
  })

  it('plataformas: catálogo con select, casillas y guardado con pausa', async () => {
    render(<SalaSettings {...PROPS} initialPlatforms={{ services: [8], region: 'ES' }} />)
    const section = screen.getByRole('region', { name: 'sala.sections.platforms' })
    expect(within(section).getByRole('combobox', { name: 'region' })).toHaveValue('ES')
    const boxes = within(section).getAllByRole('checkbox')
    expect(boxes.filter((b) => (b as HTMLInputElement).checked)).toHaveLength(1)
    const unchecked = boxes.find((b) => !(b as HTMLInputElement).checked)!
    fireEvent.click(unchecked)
    expect(notice('platforms')).toHaveTextContent('saving')
    await vi.advanceTimersByTimeAsync(800)
    await waitFor(() => expect(notice('platforms')).toHaveTextContent('saved'))
    const put = (global.fetch as ReturnType<typeof vi.fn>).mock.calls.find(([url]) => url === '/api/settings/platforms')
    expect(JSON.parse(put![1].body).services).toHaveLength(2)
  })

  it('plataformas en la demo: se ven pero no se cambian', () => {
    render(<SalaSettings {...PROPS} isDemo initialPlatforms={{ services: [8], region: 'ES' }} />)
    const section = screen.getByRole('region', { name: 'sala.sections.platforms' })
    expect(within(section).getAllByRole('checkbox')[0]).toBeDisabled()
    expect(within(section).getByRole('combobox', { name: 'region' })).toBeDisabled()
    expect(section).toHaveTextContent('demoLocked')
  })

  it('privacidad: grupo con las etiquetas de /privacy y sus ayudas', () => {
    render(<SalaSettings {...PROPS} />)
    const group = screen.getByRole('radiogroup', { name: 'libraryVisibility' })
    expect(within(group).getAllByRole('radio').map((r) => r.getAttribute('value'))).toEqual(['public', 'friends', 'private'])
    expect(within(group).getByRole('radio', { name: 'visibility.public' })).toBeChecked()
  })
})
