'use client'

// ============================================================
// KULTURA — Ajustes en «Sala» › Tus datos (fase 8.5 A4, SALA_AJUSTES)
//
// - Exportar: un JSON con todo lo tuyo. El texto sigue a `export-collect.ts`:
//   van los mensajes que enviaste (todos) y los que te han escrito en las
//   conversaciones en las que sigues; lo que te escribieron en las que dejaste, no.
// - Importar una copia de KULTURA (el JSON de exportar). El input va oculto y
//   fuera del Tab: lo maneja el botón.
// - Importar desde otras apps vive en su página (`/settings/import`).
//
// Los resultados (exportar, importar) se quedan en la sección, en su región
// (`data`), no en un toast (B9). Lo que no se encontró en el catálogo, en otra
// región que ya estaba, para que se anuncie al llegar.
// ============================================================

import { useTranslations } from 'next-intl'
import { LEGAL_CONTACT_EMAIL } from '@/app/.well-known/contact'
import type { AccountSettings } from '@/hooks/useAccountSettings'
import { SalaButton } from '@/components/sala/SalaButton'
import { SalaLink } from '@/components/sala/SalaLink'

type Props = Pick<
  AccountSettings,
  'exporting' | 'handleExportData' | 'importing' | 'importInputRef' | 'handleImportData' | 'importUnresolved'
>

export function SalaDataSection({
  exporting,
  handleExportData,
  importing,
  importInputRef,
  handleImportData,
  importUnresolved,
}: Props) {
  const t = useTranslations('settings')

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col items-start gap-3" data-sala-settings-export="">
        <p id="sala-export-hint" className="sala-type-small text-sala-ink-secondary">
          {t('exportDataHint', { email: LEGAL_CONTACT_EMAIL })}
        </p>
        <SalaButton
          variant="secondary"
          onClick={handleExportData}
          loading={exporting}
          loadingLabel={t('sala.exporting')}
          aria-describedby="sala-export-hint"
        >
          {t('exportData')}
        </SalaButton>
      </div>

      <div className="flex flex-col items-start gap-3" data-sala-settings-import="">
        <p id="sala-import-hint" className="sala-type-small text-sala-ink-secondary">
          {t('importDataHint')}
        </p>
        <input
          ref={importInputRef}
          type="file"
          accept="application/json,.json"
          className="sr-only"
          tabIndex={-1}
          aria-hidden="true"
          onChange={handleImportData}
        />
        <SalaButton
          variant="secondary"
          onClick={() => importInputRef.current?.click()}
          loading={importing}
          loadingLabel={t('sala.importing')}
          aria-describedby="sala-import-hint"
        >
          {t('sala.importKultura')}
        </SalaButton>
        <div role="status" data-sala-settings-notice="import-unresolved">
          {importUnresolved > 0 ? (
            <p className="sala-type-small text-sala-ink-secondary">
              {t('importUnresolved', { count: importUnresolved })}
            </p>
          ) : null}
        </div>
        <SalaLink variant="standalone" href="/settings/import">
          {t('sala.importOtherApps')}
        </SalaLink>
      </div>
    </div>
  )
}
