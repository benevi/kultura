// ============================================================
// KULTURA — /settings/import en «Sala» (fase 8.5 A5, SALA_AJUSTES)
//
// Con los textos reales (es y en): el flujo completo (elegir → vista previa →
// importar → resumen), lo que se anuncia en cada fase (región de estado que ya
// estaba), los errores en la pantalla (archivo que no se entiende, fallo de
// red, CSV de Letterboxd), la demo y axe. Los textos de cada fuente y la
// mecánica de subir el archivo son los de `ImportClient`.
// ============================================================

import { render, screen, fireEvent, waitFor, within } from '@testing-library/react'
import { NextIntlClientProvider } from 'next-intl'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import axe from 'axe-core'
import es from '../../../messages/es.json'
import en from '../../../messages/en.json'

vi.mock('@/i18n/navigation', () => ({
  Link: ({ children, href, ...rest }: { children: React.ReactNode; href: string }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}))

import { ImportMessages } from '@/lib/import/i18n'
import { SalaImport } from '@/components/settings/sala/import/SalaImport'
import { SalaImportFlow } from '@/components/settings/sala/import/SalaImportFlow'

function renderIn(locale: 'es' | 'en', isDemo = false) {
  const messages = locale === 'es' ? es : en
  return render(
    <NextIntlClientProvider
      locale={locale}
      messages={messages}
      onError={(err) => {
        throw err
      }}
    >
      <ImportMessages locale={locale} messages={messages.import}>
        <SalaImport locale={locale} userId="user-a" isDemo={isDemo} backLabel={messages.settings.title} />
      </ImportMessages>
    </NextIntlClientProvider>
  )
}

const CSV = `Date,Name,Year,Letterboxd URI,Rating
2023-01-04,Dune,2021,https://boxd.it/qMgS,4.5
2023-01-05,Película rara,1901,https://boxd.it/1Y0w,3
`

function pickFile(container: HTMLElement, content = CSV, name = 'ratings.csv') {
  const input = container.querySelector('input[type="file"]') as HTMLInputElement
  fireEvent.change(input, { target: { files: [new File([content], name, { type: 'text/csv' })] } })
}

const status = () => document.querySelector('[data-sala-import-status]') as HTMLElement
const fileAlert = () => document.querySelector('[data-sala-import-notice="file"]') as HTMLElement

const fetchMock = vi.fn()
beforeEach(() => {
  fetchMock.mockReset()
  vi.stubGlobal('fetch', fetchMock)
  window.localStorage.clear()
  URL.createObjectURL = vi.fn(() => 'blob:x')
  URL.revokeObjectURL = vi.fn()
})
afterEach(() => {
  vi.unstubAllGlobals()
})

function okBatch() {
  fetchMock.mockImplementation(async (_url: string, init: RequestInit) => {
    const body = JSON.parse(String(init.body))
    return new Response(
      JSON.stringify({
        data: {
          results: body.items.map((i: { key: string; title: string }) =>
            i.title === 'Dune'
              ? { key: i.key, outcome: 'added', mediaId: 'movie_438631', title: 'Dune', year: 2021, by: 'title_year' }
              : { key: i.key, outcome: 'unmatched' }
          ),
          diaryImported: 0,
        },
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    )
  })
}

describe('Importar en «Sala»', () => {
  it('cabecera: vuelta a Ajustes, un h1 y las regiones que anuncian, desde el principio', () => {
    renderIn('es')
    expect(screen.getByRole('link', { name: /Ajustes/ })).toHaveAttribute('href', '/settings')
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(es.import.title)
    expect(status()).toHaveAttribute('role', 'status')
    expect(fileAlert()).toHaveAttribute('role', 'alert')
    // Los textos de cada fuente, los de siempre.
    for (const source of ['letterboxd', 'mal', 'goodreads', 'imdb', 'tvtime'] as const) {
      const s = (es.import.sources as Record<string, { name: string; how: string }>)[source]
      if (!s) continue
      expect(screen.getByText(s.name)).toBeInTheDocument()
      expect(screen.getByText(s.how)).toBeInTheDocument()
    }
    // El input del archivo no es una parada de Tab: lo maneja el botón.
    const input = document.querySelector('input[type="file"]') as HTMLInputElement
    expect(input).toHaveAttribute('tabindex', '-1')
    expect(screen.getByRole('button', { name: es.import.chooseFile })).toBeInTheDocument()
  })

  it.each(['es', 'en'] as const)('flujo completo en %s: cada fase se anuncia y el resumen recibe el foco', async (locale) => {
    okBatch()
    const { container } = renderIn(locale)
    pickFile(container)

    const start = await screen.findByRole('button', { name: locale === 'es' ? 'Importar 2 títulos' : 'Import 2 titles' })
    expect(status()).toHaveTextContent(locale === 'es' ? 'Letterboxd: 2 títulos' : 'Letterboxd: 2 titles')
    fireEvent.click(start)

    const done = await screen.findByRole('heading', { name: locale === 'es' ? 'Importación terminada' : 'Import finished' })
    await waitFor(() => expect(done).toHaveFocus())
    expect(status()).toHaveTextContent('')
    const sent = JSON.parse(String(fetchMock.mock.calls[0][1].body))
    expect(sent.source).toBe('letterboxd')
    expect(screen.getByText(locale === 'es' ? '1 añadido' : '1 added')).toBeInTheDocument()
    const search = screen.getByRole('link', { name: locale === 'es' ? 'Buscar «Película rara»' : 'Search “Película rara”' })
    expect(search).toHaveAttribute('href', '/discover?type=movie&page=1&q=Pel%C3%ADcula%20rara')
    expect(screen.getByRole('link', { name: locale === 'es' ? es.import.toLibrary : en.import.toLibrary })).toHaveAttribute('href', '/library')
    fireEvent.click(screen.getByRole('button', { name: locale === 'es' ? 'Descargar informe (CSV)' : 'Download report (CSV)' }))
    expect(URL.createObjectURL).toHaveBeenCalled()
  })

  it('compacto (bienvenida, En4): sin introducción ni «Cómo sacarlo», títulos `h3`, sin «Ir a la biblioteca» y avisa de lo que queda', async () => {
    okBatch()
    const onFinished = vi.fn()
    const { container } = render(
      <NextIntlClientProvider locale="es" messages={es}>
        <ImportMessages locale="es" messages={es.import}>
          <SalaImportFlow locale="es" userId="user-a" isDemo={false} onFinished={onFinished} compact />
        </ImportMessages>
      </NextIntlClientProvider>
    )
    expect(screen.queryByText(es.import.intro)).not.toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: es.import.howTo })).not.toBeInTheDocument()
    pickFile(container)
    expect(await screen.findByRole('heading', { level: 3, name: /Letterboxd/ })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Importar 2 títulos' }))
    const done = await screen.findByRole('heading', { level: 3, name: 'Importación terminada' })
    await waitFor(() => expect(done).toHaveFocus())
    expect(screen.queryByRole('link', { name: es.import.toLibrary })).not.toBeInTheDocument()
    expect(onFinished).toHaveBeenCalled()
  })

  // El tope se pasa como número: antes iba como texto («10.000») y el plural lo
  // leía como 10 (y en inglés, «10,000», como NaN).
  it.each([
    ['es', '10.000 títulos'],
    ['en', '10,000 titles'],
  ] as const)('el tope de títulos se lee bien en %s', (locale, text) => {
    renderIn(locale)
    expect(screen.getByText(new RegExp(text))).toBeInTheDocument()
  })

  it('archivo que no se reconoce: el error va en la región de alerta que ya estaba', async () => {
    const { container } = renderIn('es')
    pickFile(container, 'foo,bar\n1,2\n', 'cosas.csv')
    await waitFor(() => expect(fileAlert()).toHaveTextContent('No reconocemos este archivo'))
    // Se puede elegir otro sin más.
    expect(screen.getByRole('button', { name: es.import.chooseFile })).toBeInTheDocument()
  })

  it('sesión caducada: para, lo dice una vez en la alerta y no ofrece «Seguir»', async () => {
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify({ error: { code: 'unauthorized', message: 'auth' } }), { status: 401 })
    )
    const { container } = renderIn('es')
    pickFile(container)
    fireEvent.click(await screen.findByRole('button', { name: 'Importar 2 títulos' }))
    await waitFor(() => expect(fileAlert()).toHaveTextContent(es.import.runErrors.auth))
    expect(screen.getAllByText(es.import.runErrors.auth)).toHaveLength(1)
    expect(screen.queryByRole('button', { name: es.import.resume })).toBeNull()
    expect(screen.getByRole('progressbar', { name: es.import.progressLabel })).toBeInTheDocument()
  })

  it('pausa: se dice en la región de estado y queda «Seguir»', async () => {
    let release: () => void = () => {}
    fetchMock.mockImplementation(
      () =>
        new Promise((_resolve, reject) => {
          release = () => reject(new DOMException('aborted', 'AbortError'))
        })
    )
    const { container } = renderIn('es')
    pickFile(container)
    fireEvent.click(await screen.findByRole('button', { name: 'Importar 2 títulos' }))
    await waitFor(() => expect(status()).toHaveTextContent('Importando'))
    fireEvent.click(screen.getByRole('button', { name: es.import.pause }))
    release()
    await waitFor(() => expect(status()).toHaveTextContent(es.import.paused))
    expect(screen.getByRole('button', { name: es.import.resume })).toBeInTheDocument()
    expect(fileAlert()).toHaveTextContent('')
  })

  it('Letterboxd: si el CSV no baja, lo dice en su región de alerta', async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 500 }))
    renderIn('es')
    const section = document.querySelector('[data-sala-import-section="letterboxd"]') as HTMLElement
    fireEvent.click(within(section).getByRole('button', { name: es.import.export.watched }))
    await waitFor(() =>
      expect(section.querySelector('[data-sala-import-notice="letterboxd"]')).toHaveTextContent(es.import.export.error)
    )
    expect(fetchMock).toHaveBeenCalledWith('/api/account/export/letterboxd?list=watched')
  })

  it('la demo no ve el selector de archivo', () => {
    const { container } = renderIn('es', true)
    expect(screen.getByText(es.import.demo)).toBeInTheDocument()
    expect(container.querySelector('input[type="file"]')).toBeNull()
  })

  it('axe (sin contraste, que jsdom no mide): la página al llegar y la vista previa', async () => {
    const { container } = renderIn('es')
    const run = () =>
      axe.run(container, {
        runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] },
        rules: { 'color-contrast': { enabled: false } },
      })
    expect((await run()).violations.map((v) => v.id)).toEqual([])
    pickFile(container)
    await screen.findByRole('button', { name: 'Importar 2 títulos' })
    expect((await run()).violations.map((v) => v.id)).toEqual([])
  })
})
