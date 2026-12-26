// ============================================================
// /suggestions en «Sala» (SALA_AJUSTES): campos con su nombre, tipo con
// aria-pressed, errores enlazados con el foco en el primero, fallo del envío
// anunciado y éxito con el foco.
// ============================================================

import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('next-intl', () => ({ useTranslations: (ns: string) => (key: string) => `${ns}.${key}` }))

import { SalaSuggestions } from '@/components/suggestions/sala/SalaSuggestions'

const SUBJECT = 'suggestions.subjectLabel'
const DESCRIPTION = 'suggestions.descriptionLabel'

function respond(status: number, body: unknown) {
  const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } }))
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

function fillAndSend() {
  fireEvent.click(screen.getByRole('button', { name: 'suggestions.typeBug' }))
  fireEvent.change(screen.getByRole('textbox', { name: SUBJECT }), { target: { value: '  Asunto ' } })
  fireEvent.change(screen.getByRole('textbox', { name: DESCRIPTION }), { target: { value: 'Una descripción suficientemente larga' } })
  fireEvent.click(screen.getByRole('button', { name: 'suggestions.submit' }))
}

afterEach(() => vi.unstubAllGlobals())

describe('SalaSuggestions', () => {
  it('h1, campos con nombre y tipo como conmutadores en su grupo', () => {
    render(<SalaSuggestions />)
    expect(screen.getByRole('heading', { level: 1, name: 'suggestions.title' })).toBeInTheDocument()
    expect(screen.getByRole('group', { name: 'suggestions.typeLabel' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'suggestions.typeFeature' })).toHaveAttribute('aria-pressed', 'true')
    fireEvent.click(screen.getByRole('button', { name: 'suggestions.typeBug' }))
    expect(screen.getByRole('button', { name: 'suggestions.typeBug' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'suggestions.typeFeature' })).toHaveAttribute('aria-pressed', 'false')
  })

  it('enviar vacío: errores enlazados, foco en el primero y nada enviado', () => {
    const fetchMock = respond(200, { data: null })
    render(<SalaSuggestions />)
    fireEvent.click(screen.getByRole('button', { name: 'suggestions.submit' }))
    const subject = screen.getByRole('textbox', { name: SUBJECT })
    expect(subject).toHaveAttribute('aria-invalid', 'true')
    expect(subject).toHaveAccessibleDescription(/errorSubjectShort/)
    expect(screen.getByRole('textbox', { name: DESCRIPTION })).toHaveAccessibleDescription(/errorDescriptionShort/)
    expect(subject).toHaveFocus()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('envía lo escrito; el éxito recibe el foco y «Enviar otro» vuelve vacío', async () => {
    const fetchMock = respond(200, { data: null })
    render(<SalaSuggestions />)
    fillAndSend()
    expect(await screen.findByText('suggestions.success')).toBeInTheDocument()
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe('/api/suggestions')
    expect(JSON.parse(init.body)).toEqual({ type: 'bug', subject: 'Asunto', description: 'Una descripción suficientemente larga' })
    await waitFor(() => expect(document.activeElement).toHaveAttribute('data-sala-notice', 'success'))
    fireEvent.click(screen.getByRole('button', { name: 'suggestions.newFeedback' }))
    expect(screen.getByRole('textbox', { name: SUBJECT })).toHaveValue('')
  })

  it('si no llega, lo anuncia y conserva lo escrito', async () => {
    respond(500, { error: { code: 'internal' } })
    render(<SalaSuggestions />)
    fillAndSend()
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('suggestions.error'))
    expect(screen.getByRole('textbox', { name: DESCRIPTION })).toHaveValue('Una descripción suficientemente larga')
  })
})
