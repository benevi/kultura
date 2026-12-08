'use client'

// ============================================================
// KULTURA — Importar en «Sala» › el flujo (fase 8.5 A5)
//
// Las cuatro fases de `ImportClient` con `useImportFlow` (sin tocar): elegir o
// soltar el archivo, vista previa, importando, terminado. Lo que pasa se dice
// en dos regiones que están desde el principio:
//
// - `data-sala-import-status` (`role="status"`, solo para el lector: lo mismo
//   se ve en la tarjeta de la fase): leyendo, qué se ha reconocido, el avance
//   y la pausa. Al terminar calla: el foco va al título del resumen
//   y el lector lo lee ahí (dos veces sería ruido).
// - `data-sala-import-notice="file"` (`role="alert"`): el archivo no se
//   entiende, y los fallos que paran la importación (sesión, red, servidor).
// ============================================================

import { useRef, useState } from 'react'
import { useImportT, type ImportTranslator } from '@/lib/import/i18n'
import { countResults } from '@/lib/import/run'
import { summarizeImport } from '@/lib/import/parse-file'
import { MAX_IMPORT_ITEMS } from '@/lib/import/limits'
import { IMPORT_SOURCES } from '@/lib/import/types'
import { cn } from '@/lib/utils/index'
import { ACCEPT, MB } from '@/app/[locale]/(app)/settings/import/_components/shared'
import { useImportFlow, type ImportFlow } from '@/app/[locale]/(app)/settings/import/_components/useImportFlow'
import { SalaButton } from '@/components/sala/SalaButton'
import { SalaNotice } from '@/components/sala/SalaNotice'
import { SalaImportDone, SalaImportPreview, SalaImportRunning } from './SalaImportPhases'

/** Lo que dice la región de estado en cada fase (vacío si no hay nada que decir). */
export function importStatus(t: ImportTranslator, flow: Pick<ImportFlow, 'phase' | 'parsed' | 'progress' | 'runError'>): string {
  const { phase, parsed, progress, runError } = flow
  if (phase === 'reading') return t('reading')
  if (!parsed) return ''
  const total = parsed.items.length
  if (phase === 'preview') {
    return t('previewTitle', { source: t(`sources.${parsed.source}.name`), count: summarizeImport(parsed.items).total })
  }
  if (phase === 'paused') return runError ? '' : t('paused')
  if (phase === 'running') {
    if (progress?.phase === 'retrying') return t('retrying')
    if (progress?.phase === 'waiting') return t('waiting')
    return t('running', { processed: progress?.processed ?? 0, total })
  }
  return ''
}

function SalaFilePicker({ phase, read, compact }: Pick<ImportFlow, 'phase' | 'read'> & { compact: boolean }) {
  const t = useImportT()
  const inputRef = useRef<HTMLInputElement>(null)
  const [dragging, setDragging] = useState(false)

  return (
    <>
      {!compact && (
        <div className="flex flex-col gap-2">
          <p className="sala-type-text">{t('intro')}</p>
          <p className="sala-type-small text-sala-ink-secondary">{t('keepNote')}</p>
        </div>
      )}

      <section
        aria-label={t('dropZoneLabel')}
        data-sala-import-drop=""
        onDragOver={(e) => {
          e.preventDefault()
          setDragging(true)
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault()
          setDragging(false)
          void read(Array.from(e.dataTransfer.files))
        }}
        className={cn(
          'flex flex-col items-center gap-3 border-2 border-dashed px-5 py-8 text-center transition-colors duration-sala-fast ease-sala motion-reduce:transition-none',
          dragging ? 'border-sala-ink bg-sala-panel' : 'border-sala-border'
        )}
      >
        {/* Input oculto y fuera del orden de Tab: lo maneja el botón (patrón de Ajustes). */}
        <input
          ref={inputRef}
          type="file"
          accept={ACCEPT}
          multiple
          className="sr-only"
          tabIndex={-1}
          aria-hidden="true"
          onChange={(e) => void read(Array.from(e.target.files ?? []))}
        />
        <SalaButton
          variant="primary"
          loading={phase === 'reading'}
          loadingLabel={t('reading')}
          onClick={() => inputRef.current?.click()}
        >
          {t('chooseFile')}
        </SalaButton>
        <p className="sala-type-small text-sala-ink-secondary">
          {t('dropHint', { mb: MB, max: MAX_IMPORT_ITEMS })}
        </p>
        <p className="max-w-[52ch] sala-type-small text-sala-ink-secondary">{t('privacy')}</p>
      </section>
    </>
  )
}

/** Cómo sacar el archivo de cada app (desplegables): los textos de siempre. */
function SalaImportHowTo() {
  const t = useImportT()
  return (
    <section
      aria-labelledby="import-howto"
      data-sala-import-section="howto"
      className="flex flex-col gap-4 border-t-2 border-sala-ink pt-6"
    >
      <h2 id="import-howto" className="sala-type-data">
        {t('howTo')}
      </h2>
      <div className="flex flex-col border-t border-sala-border">
        {IMPORT_SOURCES.map((source) => (
          <details key={source} className="group border-b border-sala-border">
            <summary className="flex min-h-sala-target cursor-pointer list-none items-center justify-between gap-3 py-2 sala-type-label sala-focused:sala-focus [&::-webkit-details-marker]:hidden">
              {t(`sources.${source}.name`)}
              <span aria-hidden="true" className="transition-transform group-open:rotate-180 motion-reduce:transition-none">
                ▾
              </span>
            </summary>
            <p className="pb-4 sala-type-small text-sala-ink-secondary">{t(`sources.${source}.how`)}</p>
          </details>
        ))}
      </div>
    </section>
  )
}

/**
 * `onFinished`: lo que queda en la biblioteca al terminar (la bienvenida lo
 * cuenta como notas, F-26). `compact` (bienvenida, como `ImportClient compact`):
 * sin la introducción, sin «Cómo sacarlo» y sin «Ir a la biblioteca»; los
 * títulos de las fases, `h3` bajo el `h2` del panel.
 */
export function SalaImportFlow({
  locale,
  userId,
  isDemo,
  onFinished,
  compact = false,
}: {
  locale: 'es' | 'en'
  userId: string
  isDemo: boolean
  onFinished?: (inLibrary: number) => void
  compact?: boolean
}) {
  const heading = compact ? 'h3' : 'h2'
  const t = useImportT()
  const flow = useImportFlow({ userId, isDemo, onFinished })
  const { phase, parsed } = flow

  if (isDemo) {
    return (
      <SalaNotice tone="info" live="off" data-sala-import-demo="">
        {t('demo')}
      </SalaNotice>
    )
  }

  const counts = countResults(flow.results)
  const failure = flow.parseError
    ? t(`parseErrors.${flow.parseError}`, { mb: MB })
    : phase === 'paused' && flow.runError
      ? t(`runErrors.${flow.runError}`)
      : null

  return (
    <div className="flex flex-col gap-6">
      {(phase === 'idle' || phase === 'reading' || phase === 'error') && (
        <SalaFilePicker phase={phase} read={flow.read} compact={compact} />
      )}

      {/* Lo que se ve ya está en la tarjeta de cada fase: esta región solo habla. */}
      <div role="status" data-sala-import-status="" className="sr-only">
        {importStatus(t, flow)}
      </div>
      <div role="alert" data-sala-import-notice="file" className="-mt-6">
        {failure ? (
          <SalaNotice tone="error" live="off" className="mt-6">
            {failure}
          </SalaNotice>
        ) : null}
      </div>

      {phase === 'preview' && parsed && (
        <SalaImportPreview
          parsed={parsed}
          ambiguousAs={flow.ambiguousAs}
          chooseAmbiguous={flow.chooseAmbiguous}
          previous={flow.previous}
          start={flow.start}
          startOver={flow.startOver}
          reset={flow.reset}
          heading={heading}
        />
      )}

      {(phase === 'running' || phase === 'paused') && parsed && (
        <SalaImportRunning
          parsed={parsed}
          counts={counts}
          phase={phase}
          progress={flow.progress}
          runError={flow.runError}
          results={flow.results}
          start={flow.start}
          pause={flow.pause}
          heading={heading}
        />
      )}

      {phase === 'done' && parsed && (
        <SalaImportDone
          locale={locale}
          parsed={parsed}
          counts={counts}
          statusRef={flow.statusRef}
          diary={flow.diary}
          results={flow.results}
          start={flow.start}
          reset={flow.reset}
          compact={compact}
          heading={heading}
        />
      )}

      {!compact && (phase === 'idle' || phase === 'reading' || phase === 'error') && <SalaImportHowTo />}
    </div>
  )
}
