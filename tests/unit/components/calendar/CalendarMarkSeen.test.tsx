// ============================================================
// KULTURA — «Visto» / «Leído» del calendario (fase 8.5 Cal5)
// Se pulsa y se queda pulsado, guarda el progreso con el POST de siempre,
// avisa con «Deshacer» (que guarda lo de antes) y, si falla, vuelve atrás.
// ============================================================

import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { describe, it, expect, vi, beforeEach } from 'vitest'

const h = vi.hoisted(() => ({ save: vi.fn() }))
vi.mock('@/lib/library/actions', () => ({ saveLibraryEntry: h.save }))
vi.mock('next-intl', () => ({ useTranslations: () => (k: string) => k, useLocale: () => 'es' }))

import { SalaToastProvider } from '@/components/sala/SalaToast'
import { CalendarMarkSeen } from '@/components/calendar/sala/CalendarMarkSeen'

const LABELS = {
  label: 'Visto',
  context: 'Frieren, Episodio 12',
  done: 'Marcado como visto: Frieren, Episodio 12.',
  undone: 'Deshecho: Frieren vuelve a como estaba.',
  failed: 'No hemos podido guardar el progreso de «Frieren».',
  undo: 'Deshacer',
}

function mount(before: { episode: number; total?: number } | null = { episode: 11, total: 28 }) {
  return render(
    <SalaToastProvider labels={{ region: 'Avisos', dismiss: 'Cerrar', hint: 'F8' }}>
      <CalendarMarkSeen mediaId="anime_al-1" marked={{ episode: 12, total: 28 }} before={before} labels={LABELS} />
    </SalaToastProvider>
  )
}
const button = () => screen.getByRole('button', { name: 'Visto: Frieren, Episodio 12' })
const zone = () => screen.getByRole('region', { name: 'Avisos' })

beforeEach(() => {
  h.save.mockReset()
  h.save.mockResolvedValue({})
})

describe('CalendarMarkSeen', () => {
  it('sin pulsar: botón con el texto visible al principio del nombre (2.5.3) y aria-pressed=false', () => {
    mount()
    expect(button()).toHaveAttribute('aria-pressed', 'false')
    expect(button().querySelector('svg')).toBeNull()
  })

  it('al pulsar guarda el progreso hasta ese episodio, se queda pulsado con la marca y avisa con «Deshacer»', async () => {
    mount()
    fireEvent.click(button())
    expect(button()).toHaveAttribute('aria-pressed', 'true')
    expect(button().querySelector('svg')).not.toBeNull()
    await waitFor(() => expect(within(zone()).getByText(LABELS.done)).toBeInTheDocument())
    expect(h.save).toHaveBeenCalledWith({ mediaId: 'anime_al-1', status: 'in_progress', progress: { episode: 12, total: 28 } })
    // El foco no se ha movido del botón.
    expect(within(zone()).getByRole('button', { name: 'Deshacer' })).toBeInTheDocument()
  })

  it('«Deshacer» guarda lo de antes y el botón vuelve a sin pulsar', async () => {
    mount()
    fireEvent.click(button())
    const undo = await within(zone()).findByRole('button', { name: 'Deshacer' })
    await act(async () => fireEvent.click(undo))
    await waitFor(() => expect(h.save).toHaveBeenLastCalledWith({ mediaId: 'anime_al-1', status: 'in_progress', progress: { episode: 11, total: 28 } }))
    expect(button()).toHaveAttribute('aria-pressed', 'false')
    await waitFor(() => expect(within(zone()).getByText(LABELS.undone)).toBeInTheDocument())
  })

  it('volver a pulsarlo deshace (sin progreso antes: se quita)', async () => {
    mount(null)
    fireEvent.click(button())
    await waitFor(() => expect(h.save).toHaveBeenCalledTimes(1))
    await act(async () => fireEvent.click(button()))
    await waitFor(() => expect(h.save).toHaveBeenLastCalledWith({ mediaId: 'anime_al-1', status: 'in_progress', progress: null }))
    expect(button()).toHaveAttribute('aria-pressed', 'false')
  })

  it('si falla, vuelve atrás y avisa del error', async () => {
    h.save.mockRejectedValue(new Error('500'))
    mount()
    fireEvent.click(button())
    await waitFor(() => expect(within(zone()).getByText(LABELS.failed)).toBeInTheDocument())
    expect(button()).toHaveAttribute('aria-pressed', 'false')
  })

  it('dos toques seguidos: una petición cada vez y gana el último (no se pierde en silencio)', async () => {
    let resolve: (v: unknown) => void = () => {}
    h.save.mockImplementation(() => new Promise((r) => (resolve = r)))
    mount()
    fireEvent.click(button())
    fireEvent.click(button())
    expect(h.save).toHaveBeenCalledTimes(1)
    await act(async () => resolve({}))
    await waitFor(() => expect(h.save).toHaveBeenCalledTimes(2))
    expect(h.save).toHaveBeenLastCalledWith({ mediaId: 'anime_al-1', status: 'in_progress', progress: { episode: 11, total: 28 } })
    await act(async () => resolve({}))
    expect(button()).toHaveAttribute('aria-pressed', 'false')
  })

  it('«Deshacer» del aviso cuando ya se desmarcó con el botón: no guarda otra vez, pero lo dice', async () => {
    mount()
    fireEvent.click(button())
    const undo = await within(zone()).findByRole('button', { name: 'Deshacer' })
    await act(async () => fireEvent.click(button()))
    await waitFor(() => expect(h.save).toHaveBeenCalledTimes(2))
    await act(async () => fireEvent.click(undo))
    expect(h.save).toHaveBeenCalledTimes(2)
    await waitFor(() => expect(within(zone()).getAllByText(LABELS.undone).length).toBeGreaterThan(0))
  })
})
