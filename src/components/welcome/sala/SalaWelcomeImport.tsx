'use client'

// ============================================================
// KULTURA — «¿Vienes de otra app?» en la bienvenida de «Sala» (En4, F-26)
//
// El mismo paso opcional que `WelcomeImport`, después de las obras: quien
// llega de Letterboxd, MyAnimeList o Goodreads se trae su historial y lo
// importado cuenta como notas. Cerrado por defecto; el importador es el de
// Ajustes en «Sala» (`SalaImportFlow`) y solo se descarga al abrirlo.
// ============================================================

import { useState } from 'react'
import dynamic from 'next/dynamic'
import { useTranslations, type AbstractIntlMessages } from 'next-intl'
import { ImportMessages, useImportT } from '@/lib/import/i18n'
import { SalaButton } from '@/components/sala/SalaButton'

/** Mientras llega el importador: que no quede el panel en blanco. */
function ImportLoading() {
  const t = useTranslations('auth')
  return (
    <p role="status" className="sala-type-small text-sala-ink-secondary">
      {t('loading')}
    </p>
  )
}

const SalaImportFlow = dynamic(
  () => import('@/components/settings/sala/import/SalaImportFlow').then((m) => m.SalaImportFlow),
  { ssr: false, loading: () => <ImportLoading /> }
)

interface SalaWelcomeImportProps {
  locale: 'es' | 'en'
  /** Subárbol `import` de los mensajes. Sin textos, el paso opcional no se pinta. */
  messages?: AbstractIntlMessages | null
  /** Cuenta de la sesión. Sin ella, no se pinta. */
  userId?: string | null
  onFinished: (inLibrary: number) => void
}

export function SalaWelcomeImport({ locale, messages, userId, onFinished }: SalaWelcomeImportProps) {
  if (!messages || !userId) return null
  return (
    <ImportMessages locale={locale} messages={messages}>
      <Panel locale={locale} userId={userId} onFinished={onFinished} />
    </ImportMessages>
  )
}

function Panel({ locale, userId, onFinished }: { locale: 'es' | 'en'; userId: string; onFinished: (inLibrary: number) => void }) {
  const t = useImportT()
  const [open, setOpen] = useState(false)
  // Una vez abierto se queda montado: cerrar el panel no corta una importación en marcha.
  const [mounted, setMounted] = useState(false)

  return (
    <section aria-labelledby="welcome-import" data-sala-welcome-import="" className="bg-sala-panel p-4 sm:p-6">
      <div className="flex flex-col items-start gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 id="welcome-import" className="sala-type-data">
            {t('welcome.title')}
          </h2>
          <p className="mt-1 max-w-prose sala-type-text text-sala-ink-secondary">{t('welcome.body')}</p>
        </div>
        <SalaButton
          // Secundario: la acción del paso sigue siendo puntuar.
          variant="secondary"
          aria-expanded={open}
          aria-controls="welcome-import-panel"
          className="shrink-0"
          onClick={() => {
            setMounted(true)
            setOpen((v) => !v)
          }}
        >
          {/* Nombre fijo: el estado lo dice `aria-expanded` («Ahora no» ya es saltar el paso). */}
          {t('welcome.open')}
        </SalaButton>
      </div>
      <div id="welcome-import-panel" hidden={!open} className="mt-6">
        {mounted && <SalaImportFlow locale={locale} userId={userId} isDemo={false} onFinished={onFinished} compact />}
      </div>
    </section>
  )
}
