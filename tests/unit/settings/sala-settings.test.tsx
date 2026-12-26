// ============================================================
// KULTURA — Ajustes en «Sala» (fase 8.5 A1, bandera SALA_AJUSTES)
//
// El armazón (un `h2` por sección, en el orden de [P8]), el Perfil con su
// «Guardar perfil» (solo lo que cambió, confirmación del nombre nuevo, errores
// del servidor en su campo, resultado en la sección), el aviso al salir con
// cambios, y lo que ya no espera a ningún botón: el idioma (guarda y cambia la
// URL, el pulsado es el de la URL: B2) y la visibilidad (B5). A4: Tus datos
// (exportar con su texto, importar, enlace a otras apps) y Eliminar cuenta
// (resumen anunciado y confirmar bloqueado hasta que llega: B6; contraseña
// vacía = «falta»: B7).
// ============================================================

import { render, screen, fireEvent, waitFor, within } from '@testing-library/react'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

vi.mock('next-intl', () => ({
  useTranslations: () =>
    Object.assign((key: string, values?: Record<string, unknown>) => (values ? `${key}:${JSON.stringify(values)}` : key), {
      // El texto del consentimiento lleva el enlace a /privacy (Q12).
      rich: (key: string) => key,
    }),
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
  // `SalaLink` (A4: «Importar desde otras apps»): un enlace sin el idioma delante.
  Link: ({ children, href, ...rest }: { children: React.ReactNode; href: string }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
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

// Push: por defecto oculto (como sin PUSH_ENABLED); los casos de A3 lo cambian.
const pushState = vi.hoisted(() => ({
  value: { state: 'hidden', otherDevices: 0, notice: null, enable: () => Promise.resolve(), disable: () => Promise.resolve() } as Record<string, unknown>,
}))
vi.mock('@/lib/push/client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/push/client')>()),
  usePushSettings: () => pushState.value,
}))

import { SalaSettings, type SalaSettingsProps } from '@/components/settings/sala/SalaSettings'
import axe from 'axe-core'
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

describe('Ajustes en «Sala» (A3): Avisos', () => {
  const HIDDEN = { ...pushState.value }
  afterEach(() => {
    pushState.value = { ...HIDDEN }
  })

  it('sin correo semanal ni push no hay sección Avisos', () => {
    render(<SalaSettings {...PROPS} />)
    expect(screen.queryByRole('heading', { level: 2, name: 'sala.sections.notifications' })).toBeNull()
  })

  it('correo semanal: interruptor con el texto que se acepta como descripción, sin tocar', () => {
    render(<SalaSettings {...PROPS} initialWeeklyEmail={{ weekly: false, consentedAt: null }} />)
    const section = screen.getByRole('region', { name: 'sala.sections.notifications' })
    const sw = within(section).getByRole('switch', { name: 'weeklyEmail' })
    expect(sw).not.toBeChecked()
    expect(sw).toHaveAccessibleDescription('weeklyEmailConsent')
    expect(section.querySelector('#email')).not.toBeNull()
    expect(within(section).getByRole('heading', { level: 3, name: 'emailSection' })).toBeInTheDocument()
  })

  it('correo semanal: activar pide la confirmación por correo (doble opt-in) y lo dice', async () => {
    replies = [{ status: 202, body: { data: { pending: true } } }]
    render(<SalaSettings {...PROPS} initialWeeklyEmail={{ weekly: false, consentedAt: null }} />)
    const sw = screen.getByRole('switch', { name: 'weeklyEmail' })
    fireEvent.click(sw)
    await waitFor(() => expect(notice('weekly-email')).toHaveTextContent('weeklyEmailPending'))
    expect(sw).not.toBeChecked()
    const put = (global.fetch as ReturnType<typeof vi.fn>).mock.calls.find(([url]) => url === '/api/email/preferences')
    expect(JSON.parse(put![1].body)).toMatchObject({ weekly: true, locale: 'es' })
  })

  it('correo semanal: si falla, el error va al interruptor y vuelve a apagado', async () => {
    replies = [{ status: 500, body: { error: { code: 'internal' } } }]
    render(<SalaSettings {...PROPS} initialWeeklyEmail={{ weekly: false, consentedAt: null }} />)
    const sw = screen.getByRole('switch', { name: 'weeklyEmail' })
    fireEvent.click(sw)
    await waitFor(() => expect(sw).toHaveAccessibleDescription(expect.stringContaining('weeklyEmailError')))
    expect(sw).not.toBeChecked()
  })

  // Av0c: con la confirmación pedida no se podía anular (el interruptor ya
  // estaba apagado) aunque el Calendario dice «Reenviar o anular en Ajustes».
  const PENDING = { weekly: false, consentedAt: null, pending: true }
  const putBodies = () =>
    (global.fetch as ReturnType<typeof vi.fn>).mock.calls
      .filter(([url]) => url === '/api/email/preferences')
      .map(([, init]) => JSON.parse(init.body as string))

  it('correo semanal pendiente: lo dice, con «Reenviar» y «Anular» y sin el «te enviaremos»', () => {
    render(<SalaSettings {...PROPS} initialWeeklyEmail={PENDING} />)
    expect(notice('weekly-email')).toHaveTextContent('weeklyEmailPending')
    expect(screen.getByRole('button', { name: 'weeklyEmailResend' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'weeklyEmailCancel' })).toBeInTheDocument()
    expect(screen.queryByText('weeklyEmailHowTo')).toBeNull()
    expect(screen.getByRole('switch', { name: 'weeklyEmail' })).not.toBeChecked()
  })

  it('«Reenviar correo» vuelve a pedir la confirmación; el tope se dice sin quitar los botones', async () => {
    replies = [
      { status: 202, body: { data: { weekly: false, pending: true } } },
      { status: 429, body: { error: { code: 'rate_limited', message: 'cooldown' } } },
    ]
    render(<SalaSettings {...PROPS} initialWeeklyEmail={PENDING} />)
    const resend = screen.getByRole('button', { name: 'weeklyEmailResend' })
    fireEvent.click(resend)
    await waitFor(() => expect(putBodies()).toHaveLength(1))
    expect(putBodies()[0]).toMatchObject({ weekly: true })
    // Un texto nuevo: si no, reenviar no daba ninguna señal.
    await waitFor(() => expect(notice('weekly-email')).toHaveTextContent('weeklyEmailResent'))
    fireEvent.click(resend)
    await waitFor(() => expect(notice('weekly-email')).toHaveTextContent('weeklyEmailCooldown'))
    expect(screen.getByRole('button', { name: 'weeklyEmailCancel' })).toBeInTheDocument()
  })

  it('«Anular» manda la baja, lo dice, quita los botones y deja el foco en el interruptor', async () => {
    replies = [{ status: 200, body: { data: { weekly: false, pending: false, consentedAt: null } } }]
    render(<SalaSettings {...PROPS} initialWeeklyEmail={PENDING} />)
    fireEvent.click(screen.getByRole('button', { name: 'weeklyEmailCancel' }))
    await waitFor(() => expect(notice('weekly-email')).toHaveTextContent('weeklyEmailCancelled'))
    expect(putBodies()[0]).toMatchObject({ weekly: false })
    expect(screen.queryByRole('button', { name: 'weeklyEmailCancel' })).toBeNull()
    const sw = screen.getByRole('switch', { name: 'weeklyEmail' })
    // El foco llega en un efecto después de pintar «Anulado».
    await waitFor(() => expect(sw).toHaveFocus())
    // El estado va también en la descripción del interruptor (el foco llega ahí).
    expect(sw).toHaveAccessibleDescription(expect.stringContaining('weeklyEmailCancelled'))
    expect(screen.getByText('weeklyEmailHowTo')).toBeInTheDocument()
  })

  it('mientras se guarda, el interruptor va con aria-disabled (no disabled) y no manda otra vez', async () => {
    let release: (r: Response) => void = () => {}
    global.fetch = vi.fn().mockImplementation(() => new Promise<Response>((r) => (release = r)))
    render(<SalaSettings {...PROPS} initialWeeklyEmail={{ weekly: false, consentedAt: null }} />)
    const sw = screen.getByRole('switch', { name: 'weeklyEmail' })
    fireEvent.click(sw)
    await waitFor(() => expect(sw).toHaveAttribute('aria-disabled', 'true'))
    expect(sw).not.toBeDisabled()
    fireEvent.click(sw)
    expect(global.fetch).toHaveBeenCalledTimes(1)
    release(new Response(JSON.stringify({ data: { weekly: false, pending: true } }), { status: 202 }))
    await waitFor(() => expect(sw).not.toHaveAttribute('aria-disabled'))
  })

  it('demo: el interruptor se ve pero no se cambia', () => {
    render(<SalaSettings {...PROPS} isDemo initialWeeklyEmail={{ weekly: false, consentedAt: null }} />)
    expect(screen.getByRole('switch', { name: 'weeklyEmail' })).toBeDisabled()
    expect(screen.getByText('weeklyEmailDemo')).toBeInTheDocument()
  })

  it('push: interruptor de este dispositivo, «Desactivar en todos» y su estado', () => {
    const enable = vi.fn(() => Promise.resolve())
    const disable = vi.fn(() => Promise.resolve())
    pushState.value = { state: 'off', otherDevices: 2, notice: null, enable, disable }
    render(<SalaSettings {...PROPS} />)
    const section = screen.getByRole('region', { name: 'sala.sections.notifications' })
    expect(section.querySelector('#push')).not.toBeNull()
    const sw = within(section).getByRole('switch', { name: 'label' })
    expect(sw).toHaveAccessibleDescription('description')
    expect(notice('push')).toHaveTextContent('off')
    fireEvent.click(sw)
    expect(enable).toHaveBeenCalled()
    fireEvent.click(within(section).getByRole('button', { name: 'disableAll' }))
    expect(disable).toHaveBeenCalledWith(true)
  })

  it('axe (sin contraste, que jsdom no mide): la sección Avisos con los dos', async () => {
    pushState.value = { ...HIDDEN, state: 'on', otherDevices: 1 }
    render(<SalaSettings {...PROPS} initialWeeklyEmail={{ weekly: true, consentedAt: '2026-11-01T00:00:00Z' }} />)
    const section = screen.getByRole('region', { name: 'sala.sections.notifications' })
    const result = await axe.run(section, {
      runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] },
      rules: { 'color-contrast': { enabled: false } },
    })
    expect(result.violations.map((v) => v.id)).toEqual([])
  })

  it('push bloqueado en el navegador: interruptor desactivado y por qué', () => {
    pushState.value = { ...HIDDEN, state: 'denied' }
    render(<SalaSettings {...PROPS} />)
    expect(screen.getByRole('switch', { name: 'label' })).toBeDisabled()
    expect(screen.getByText('denied')).toBeInTheDocument()
  })
})

describe('Ajustes en «Sala» (A4): Tus datos y Eliminar cuenta', () => {
  const SUMMARY = {
    library: 3, lists: 1, messages: 2, friends: 1, groups: null, sharedLists: null, graceDays: 7, deletionRequestedAt: null,
  }
  const ok = (data: unknown) => new Response(JSON.stringify({ data }), { status: 200 })
  const fail = (status: number, message: string) =>
    new Response(JSON.stringify({ error: { code: 'forbidden', message } }), { status })

  /** El GET del resumen espera a `release`; el DELETE contesta `onDelete`. */
  function account(onDelete: () => Response = () => ok({ scheduled: true, purgeAt: '2026-12-07T00:00:00Z' })) {
    let release: () => void = () => {}
    const gate = new Promise<void>((r) => (release = r))
    global.fetch = vi.fn().mockImplementation(async (url: string, init?: RequestInit) => {
      if (url === '/api/account' && init?.method === 'DELETE') return onDelete()
      if (url === '/api/account') {
        await gate
        return ok(SUMMARY)
      }
      return ok(null)
    })
    return () => release()
  }
  const deletes = () =>
    (global.fetch as ReturnType<typeof vi.fn>).mock.calls.filter(([url, init]) => url === '/api/account' && init?.method === 'DELETE')

  async function openDialog() {
    fireEvent.click(screen.getByRole('button', { name: 'deleteAccount' }))
    const dialog = await screen.findByRole('alertdialog')
    const confirm = within(dialog).getByRole('button', { name: 'deleteAccountConfirmButton' })
    return { dialog, confirm }
  }

  it('exportar: el botón lleva el texto de qué incluye; importar y el enlace a otras apps', () => {
    render(<SalaSettings {...PROPS} />)
    const section = screen.getByRole('region', { name: 'sala.sections.data' })
    expect(within(section).getByRole('button', { name: 'exportData' })).toHaveAccessibleDescription(
      'exportDataHint:{"email":"kultura.app.contacto@gmail.com"}'
    )
    expect(within(section).getByRole('button', { name: 'sala.importKultura' })).toHaveAccessibleDescription('importDataHint')
    expect(within(section).getByRole('link', { name: 'sala.importOtherApps' })).toHaveAttribute('href', '/settings/import')
  })

  it('importar: el input del archivo no es una parada de Tab', () => {
    render(<SalaSettings {...PROPS} />)
    const input = document.querySelector('input[type="file"]') as HTMLInputElement
    expect(input).toHaveAttribute('tabindex', '-1')
    expect(input).toHaveAttribute('aria-hidden', 'true')
  })

  it('B6: el resumen está en una región viva y no se puede confirmar hasta que llega', async () => {
    const release = account()
    render(<SalaSettings {...PROPS} />)
    const { dialog, confirm } = await openDialog()
    const summary = dialog.querySelector('[data-sala-settings-delete-summary]') as HTMLElement
    expect(summary).toHaveAttribute('role', 'status')
    expect(summary).toHaveTextContent('deleteSummaryLoading')
    expect(confirm).toBeDisabled()
    release()
    await waitFor(() => expect(summary).toHaveTextContent('deleteSummaryLoses'))
    expect(confirm).toBeEnabled()
  })

  it('B7: con la contraseña vacía (o solo espacios) dice que falta, no que es incorrecta, y no envía nada', async () => {
    account()()
    render(<SalaSettings {...PROPS} />)
    const { dialog, confirm } = await openDialog()
    await waitFor(() => expect(confirm).toBeEnabled())
    const field = within(dialog).getByLabelText('deletePasswordLabel')
    fireEvent.change(field, { target: { value: '   ' } })
    fireEvent.click(confirm)
    await waitFor(() => expect(field).toHaveAccessibleDescription(expect.stringContaining('deletePasswordMissing')))
    expect(field).toHaveAttribute('aria-invalid', 'true')
    expect(dialog).not.toHaveTextContent('deletePasswordWrong')
    expect(deletes()).toHaveLength(0)
  })

  it('B7: si el servidor dice que falta, «falta»; si es errónea, «incorrecta»; los dos en el campo', async () => {
    let reason = 'password_required'
    account(() => fail(reason === 'password_required' ? 400 : 403, reason))()
    render(<SalaSettings {...PROPS} />)
    const { dialog, confirm } = await openDialog()
    await waitFor(() => expect(confirm).toBeEnabled())
    const field = within(dialog).getByLabelText('deletePasswordLabel')
    fireEvent.change(field, { target: { value: 'x' } })
    fireEvent.click(confirm)
    await waitFor(() => expect(field).toHaveAccessibleDescription(expect.stringContaining('deletePasswordMissing')))
    // Tras cada intento la contraseña se vacía (no se queda en memoria): se vuelve a escribir.
    reason = 'wrong_password'
    fireEvent.change(field, { target: { value: 'y' } })
    fireEvent.click(confirm)
    await waitFor(() => expect(field).toHaveAccessibleDescription(expect.stringContaining('deletePasswordWrong')))
    expect(dialog.querySelector('[data-sala-dialog-error]')).toHaveTextContent('')
  })

  it('confirmar con contraseña borra y sale a la página de entrada', async () => {
    account()()
    render(<SalaSettings {...PROPS} />)
    const { dialog, confirm } = await openDialog()
    await waitFor(() => expect(confirm).toBeEnabled())
    fireEvent.change(within(dialog).getByLabelText('deletePasswordLabel'), { target: { value: 'buena' } })
    fireEvent.click(confirm)
    await waitFor(() => expect(mockPush).toHaveBeenCalledWith(expect.stringContaining('account=deletion_scheduled')))
    expect(JSON.parse(deletes()[0][1].body)).toEqual({ password: 'buena' })
  })

  it('cuenta solo con Google: sin campo; la sesión vieja se dice en el diálogo', async () => {
    account(() => fail(403, 'reauth_required'))()
    render(<SalaSettings {...PROPS} hasPassword={false} />)
    const { dialog, confirm } = await openDialog()
    expect(within(dialog).queryByLabelText('deletePasswordLabel')).toBeNull()
    await waitFor(() => expect(confirm).toBeEnabled())
    fireEvent.click(confirm)
    await waitFor(() => expect(dialog.querySelector('[data-sala-dialog-error]')).toHaveTextContent('deleteReauthRequired'))
  })

  it('axe (sin contraste): Tus datos y Eliminar cuenta', async () => {
    render(<SalaSettings {...PROPS} />)
    for (const name of ['sala.sections.data', 'deleteAccount']) {
      const result = await axe.run(screen.getByRole('region', { name }), {
        runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] },
        rules: { 'color-contrast': { enabled: false } },
      })
      expect(result.violations.map((v) => v.id)).toEqual([])
    }
  })
})
