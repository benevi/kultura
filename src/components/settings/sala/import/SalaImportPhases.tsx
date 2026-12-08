'use client'

// ============================================================
// KULTURA — Importar en «Sala» › vista previa, importando y terminado (A5)
// Las fases 2–4 de `ImportClient` con piezas de «Sala»; mismos textos y mismas
// acciones de `useImportFlow`. La fase se anuncia en la región de estado de
// `SalaImportFlow`; al terminar, el foco va al título del resumen.
// ============================================================

import { useImportT } from '@/lib/import/i18n'
import { summarizeImport } from '@/lib/import/parse-file'
import type { ImportItem, ImportOutcome, ParsedImport } from '@/lib/import/types'
import { Link } from '@/i18n/navigation'
import { UNMATCHED_SHOWN } from '@/app/[locale]/(app)/settings/import/_components/shared'
import { useDownloadReport } from '@/app/[locale]/(app)/settings/import/_components/useDownloadReport'
import type { ImportFlow } from '@/app/[locale]/(app)/settings/import/_components/useImportFlow'
import { SalaButton } from '@/components/sala/SalaButton'
import { SalaLink } from '@/components/sala/SalaLink'
import { SalaNotice } from '@/components/sala/SalaNotice'
import { SalaRadio, SalaRadioGroup } from '@/components/sala/SalaRadioGroup'

const CARD = 'flex flex-col gap-4 border-t-2 border-sala-ink pt-6'
const PILL = 'border-2 border-sala-border px-3 py-1 sala-type-label'

/** Recuento por resultado (solo lo que no es cero). */
function SalaImportCounts({ counts }: { counts: Record<ImportOutcome, number> }) {
  const t = useImportT()
  const order: ImportOutcome[] = ['added', 'updated', 'kept', 'unmatched', 'pending', 'excluded', 'invalid']
  return (
    <ul className="flex flex-wrap gap-2">
      {order.map((o) =>
        counts[o] > 0 ? (
          <li key={o} className={o === 'added' ? `${PILL} border-sala-ink` : PILL}>
            {t(`counts.${o}`, { count: counts[o] })}
          </li>
        ) : null
      )}
    </ul>
  )
}

/** Barra de avance: tinta sobre el panel, con su nombre y sus números. */
function SalaProgress({ label, value, max }: { label: string; value: number; max: number }) {
  const pct = max > 0 ? Math.round((value / max) * 100) : 0
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={value}
      className="h-3 w-full border-2 border-sala-ink forced-colors:border-[CanvasText]"
    >
      <div
        className="h-full bg-sala-ink transition-[width] duration-sala-fast ease-sala motion-reduce:transition-none forced-colors:bg-[CanvasText]"
        style={{ width: `${pct}%` }}
      />
    </div>
  )
}

/** Nivel del título de cada fase: `h2` en Ajustes, `h3` dentro del panel de la bienvenida (que ya tiene su `h2`). */
type Heading = { heading?: 'h2' | 'h3' }

type PreviewProps = { parsed: ParsedImport } & Heading & Pick<
  ImportFlow,
  'ambiguousAs' | 'chooseAmbiguous' | 'previous' | 'start' | 'startOver' | 'reset'
>

/** Fase 2: qué se ha reconocido y cuánto, avisos y lo ya importado antes. */
export function SalaImportPreview({ parsed, ambiguousAs, chooseAmbiguous, previous, start, startOver, reset, heading: H = 'h2' }: PreviewProps) {
  const t = useImportT()
  const summary = summarizeImport(parsed.items)
  const done = previous ? Array.from(previous.values()).filter((r) => r.outcome !== 'pending').length : 0
  const ambiguous = parsed.warnings.some((w) => w.code === 'ambiguous_list')

  return (
    <section aria-labelledby="import-preview" data-sala-import-section="preview" className={CARD}>
      <H id="import-preview" className="sala-type-data">
        {t('previewTitle', { source: t(`sources.${parsed.source}.name`), count: summary.total })}
      </H>
      <ul className="flex flex-wrap gap-2">
        {(['completed', 'in_progress', 'pending', 'abandoned'] as const).map((s) =>
          summary.byStatus[s] > 0 ? (
            <li key={s} className={PILL}>
              {t(`summary.${s}`, { count: summary.byStatus[s] })}
            </li>
          ) : null
        )}
        {summary.rated > 0 ? <li className={PILL}>{t('summary.rated', { count: summary.rated })}</li> : null}
        {summary.logs > 0 ? <li className={PILL}>{t('summary.logs', { count: summary.logs })}</li> : null}
      </ul>
      <p className="break-words sala-type-small text-sala-ink-secondary">
        {t('previewFiles', { files: parsed.files.map((f) => f.split('/').pop()).join(', ') })}
      </p>

      {/* La lista ambigua de Letterboxd se pregunta con su grupo (el aviso es la leyenda). */}
      {parsed.warnings
        .filter((w) => w.code !== 'ambiguous_list')
        .map((w) => (
          <SalaNotice key={w.code} tone="warning" live="off">
            {w.code === 'skipped_rows'
              ? t('warnings.skipped_rows', { count: w.count })
              : w.code === 'truncated'
                ? t('warnings.truncated', { count: w.count, max: w.max })
                : t(`warnings.${w.code}`)}
          </SalaNotice>
        ))}

      {ambiguous ? (
        <SalaRadioGroup
          legend={t('warnings.ambiguous_list')}
          name="import-ambiguous"
          value={ambiguousAs}
          onChange={(v) => chooseAmbiguous(v === 'watchlist' ? 'watchlist' : 'watched')}
        >
          <SalaRadio value="watched" label={t('ambiguousWatched')} />
          <SalaRadio value="watchlist" label={t('ambiguousWatchlist')} />
        </SalaRadioGroup>
      ) : null}

      <p className="sala-type-small text-sala-ink-secondary">{t('keepNote')}</p>
      {done > 0 ? (
        <div className="flex flex-col items-start gap-3">
          <p className="sala-type-label">{t('resumeNote', { done, total: summary.total })}</p>
          <SalaButton variant="quiet" className="-ms-6" onClick={startOver}>
            {t('startOver')}
          </SalaButton>
        </div>
      ) : null}

      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between">
        <SalaButton variant="secondary" onClick={reset}>
          {t('another')}
        </SalaButton>
        <SalaButton variant="primary" onClick={() => void start(previous)}>
          {t('start', { count: summary.total })}
        </SalaButton>
      </div>
    </section>
  )
}

type RunningProps = { parsed: ParsedImport; counts: Record<ImportOutcome, number> } & Heading & Pick<
  ImportFlow,
  'phase' | 'progress' | 'runError' | 'results' | 'start' | 'pause'
>

/** Fase 3: importando por lotes, con pausa y reanudación. */
export function SalaImportRunning({ parsed, counts, phase, progress, runError, results, start, pause, heading: H = 'h2' }: RunningProps) {
  const t = useImportT()
  const total = parsed.items.length
  return (
    <section aria-labelledby="import-running" data-sala-import-section="running" className={CARD}>
      <H id="import-running" className="sala-type-data">
        {t(`sources.${parsed.source}.name`)}
      </H>
      <SalaProgress label={t('progressLabel')} value={progress?.processed ?? 0} max={total} />
      {/* Si un fallo la para, el porqué va en la región de error de arriba (una vez). */}
      <p className="sala-type-small text-sala-ink-secondary empty:hidden">
        {phase === 'paused'
          ? runError
            ? null
            : t('paused')
          : progress?.phase === 'retrying'
            ? t('retrying')
            : progress?.phase === 'waiting'
              ? t('waiting')
              : t('running', { processed: progress?.processed ?? 0, total })}
      </p>
      <SalaImportCounts counts={counts} />
      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        {phase === 'running' ? (
          <SalaButton variant="secondary" onClick={pause}>
            {t('pause')}
          </SalaButton>
        ) : runError !== 'demo' && runError !== 'auth' ? (
          <SalaButton variant="primary" onClick={() => void start(results)}>
            {t('resume')}
          </SalaButton>
        ) : null}
      </div>
    </section>
  )
}

/** Lo que no se pudo emparejar, con enlace a buscarlo (los primeros). */
function SalaUnmatchedList({ unmatched }: { unmatched: ImportItem[] }) {
  const t = useImportT()
  return (
    <div className="flex flex-col gap-2">
      <h3 className="sala-type-label">{t('unmatchedTitle')}</h3>
      <ul className="flex flex-col border-t border-sala-border">
        {unmatched.slice(0, UNMATCHED_SHOWN).map((item) => (
          <li key={item.key} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-b border-sala-border py-2">
            <span className="min-w-0 sala-type-small text-sala-ink-secondary">
              {item.title}
              {item.year ? ` (${item.year})` : ''}
            </span>
            <SalaLink href={`/discover?type=${item.kind}&page=1&q=${encodeURIComponent(item.title)}`}>
              {t('searchFor', { title: item.title.length > 40 ? `${item.title.slice(0, 40)}…` : item.title })}
            </SalaLink>
          </li>
        ))}
      </ul>
      {unmatched.length > UNMATCHED_SHOWN ? (
        <p className="sala-type-small text-sala-ink-secondary">
          {t('unmatchedMore', { count: unmatched.length - UNMATCHED_SHOWN })}
        </p>
      ) : null}
    </div>
  )
}

type DoneProps = {
  locale: 'es' | 'en'
  parsed: ParsedImport
  counts: Record<ImportOutcome, number>
  /** En la bienvenida: sin «Ir a la biblioteca», que sacaría de ella a medias. */
  compact?: boolean
} & Heading & Pick<ImportFlow, 'statusRef' | 'diary' | 'results' | 'start' | 'reset'>

/** Fase 4: resumen, informe CSV y lo que no se pudo emparejar. */
export function SalaImportDone({ locale, parsed, counts, statusRef, diary, results, start, reset, compact = false, heading: H = 'h2' }: DoneProps) {
  const t = useImportT()
  const downloadReport = useDownloadReport(locale)
  const unmatched = parsed.items.filter((i) => results.get(i.key)?.outcome === 'unmatched')

  return (
    <section aria-labelledby="import-done" data-sala-import-section="done" className={CARD}>
      <H id="import-done" ref={statusRef} tabIndex={-1} className="sala-type-data sala-focused:sala-focus">
        {t('doneTitle')}
      </H>
      <SalaImportCounts counts={counts} />
      {diary > 0 ? <p className="sala-type-small text-sala-ink-secondary">{t('diaryImported', { count: diary })}</p> : null}

      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap">
        <SalaButton variant="secondary" onClick={() => downloadReport(parsed, results)}>
          {t('downloadReport')}
        </SalaButton>
        {counts.pending > 0 ? (
          <SalaButton variant="secondary" onClick={() => void start(results)}>
            {t('retryPending')}
          </SalaButton>
        ) : null}
        {compact ? null : (
          <SalaButton variant="primary" asChild>
            <Link href="/library">{t('toLibrary')}</Link>
          </SalaButton>
        )}
      </div>

      {unmatched.length > 0 ? <SalaUnmatchedList unmatched={unmatched} /> : null}

      <SalaButton variant="quiet" className="-ms-6 self-start" onClick={reset}>
        {t('another')}
      </SalaButton>
    </section>
  )
}
