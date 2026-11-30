'use client'

// ============================================================
// KULTURA — Exportar a Letterboxd en «Sala» (fase 8.5 A5)
// Los dos CSV de `LetterboxdExport`, con la misma llamada. El fallo va en una
// región `role="alert"` que ya estaba, para que se anuncie al llegar.
// ============================================================

import { useState } from 'react'
import { useTranslations } from 'next-intl'
import { useImportT } from '@/lib/import/i18n'
import { SalaButton } from '@/components/sala/SalaButton'
import { SalaNotice } from '@/components/sala/SalaNotice'

type List = 'watched' | 'watchlist'

export function SalaLetterboxdExport() {
  const t = useImportT()
  const tSettings = useTranslations('settings')
  const [busy, setBusy] = useState<List | null>(null)
  const [failed, setFailed] = useState(false)

  async function exportList(list: List) {
    setBusy(list)
    setFailed(false)
    try {
      const res = await fetch(`/api/account/export/letterboxd?list=${list}`)
      if (!res.ok) throw new Error(String(res.status))
      const blob = await res.blob()
      const name =
        res.headers.get('Content-Disposition')?.match(/filename="([^"]+)"/)?.[1] ?? `kultura-letterboxd-${list}.csv`
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = name
      document.body.appendChild(a)
      a.click()
      a.remove()
      URL.revokeObjectURL(url)
    } catch {
      setFailed(true)
    } finally {
      setBusy(null)
    }
  }

  return (
    <section
      aria-labelledby="letterboxd-export"
      data-sala-import-section="letterboxd"
      className="flex flex-col gap-6 border-t-2 border-sala-ink pt-6"
    >
      <h2 id="letterboxd-export" className="sala-type-data">
        {t('export.title')}
      </h2>
      <p className="sala-type-small text-sala-ink-secondary">{t('export.body')}</p>
      <div className="flex flex-col gap-3 sm:flex-row">
        {(['watched', 'watchlist'] as const).map((list) => (
          <SalaButton
            key={list}
            variant="secondary"
            loading={busy === list}
            loadingLabel={tSettings('sala.exporting')}
            disabled={busy !== null && busy !== list}
            onClick={() => void exportList(list)}
          >
            {t(`export.${list}`)}
          </SalaButton>
        ))}
      </div>
      <div role="alert" data-sala-import-notice="letterboxd">
        {failed ? (
          <SalaNotice tone="error" live="off">
            {t('export.error')}
          </SalaNotice>
        ) : null}
      </div>
    </section>
  )
}
