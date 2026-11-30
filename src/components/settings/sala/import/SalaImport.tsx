'use client'

// ============================================================
// KULTURA — /settings/import en «Sala» (fase 8.5 A5, bandera SALA_AJUSTES)
//
// La misma página que la de siempre (`ImportClient` + `LetterboxdExport`): los
// textos de cada fuente y la mecánica de subir el archivo no cambian; el
// estado sigue en `useImportFlow`. Cambia la piel y cómo se dice lo que pasa:
//
// - Una región `role="status"` que ya estaba (`data-sala-import-status`) dice
//   la fase: leyendo, qué se ha reconocido, el avance, la pausa o el fallo. Así
//   se anuncia al llegar aunque la tarjeta de la fase sea nueva.
// - Los errores (archivo que no se entiende, CSV de Letterboxd que no baja) en
//   regiones `role="alert"` que ya estaban, en la misma pantalla.
// - Al terminar, el foco va al título del resumen (como hoy).
//
// El modo `compact` de `/welcome` sigue con `ImportClient`: esto es solo la
// página de Ajustes. Solo se carga con `next/dynamic` (`SalaImportLazy`).
// ============================================================

import '@/styles/sala/tokens.css'
import '@/styles/sala/fonts.css'

import { useImportT } from '@/lib/import/i18n'
import { SalaLink } from '@/components/sala/SalaLink'
import { SalaImportFlow } from './SalaImportFlow'
import { SalaLetterboxdExport } from './SalaLetterboxdExport'

export interface SalaImportProps {
  locale: 'es' | 'en'
  userId: string
  isDemo: boolean
  /** «Ajustes», ya traducido (el enlace de vuelta). */
  backLabel: string
}

export function SalaImport({ locale, userId, isDemo, backLabel }: SalaImportProps) {
  const t = useImportT()
  return (
    <main data-sala-import="" className="page-grid [&>*]:max-w-[720px] py-6 md:py-8 font-sala-text text-sala-ink">
      <div className="flex flex-col gap-10">
        <div className="flex flex-col gap-2">
          <SalaLink variant="standalone" href="/settings" className="w-fit">
            <span aria-hidden="true">← </span>
            {backLabel}
          </SalaLink>
          <h1 className="sala-type-heading">{t('title')}</h1>
        </div>
        <SalaImportFlow locale={locale} userId={userId} isDemo={isDemo} />
        <SalaLetterboxdExport />
      </div>
    </main>
  )
}
