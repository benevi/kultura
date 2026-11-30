'use client'

// ============================================================
// KULTURA — Ajustes › Mis plataformas (F-25, PRO-6)
//
// Casillas nativas (Tab, Espacio y lector de pantalla sin trabajo extra) con
// el catálogo de TMDB de la región elegida. Se guarda solo, con una pausa
// corta para agrupar varios toques, con `PUT /api/settings/platforms`
// (saneamiento 9.2: el navegador ya no escribe en Supabase; la lógica, en
// `usePlatformsSettings`). La cuenta demo lo ve pero no lo cambia.
// ============================================================

import { useId } from 'react'
import { useTranslations } from 'next-intl'
import { cn } from '@/lib/utils/index'
import { Select } from '@/components/ui/Select'
import { PLATFORM_REGIONS, type PlatformRegion } from '@/lib/platforms/platforms'
import { usePlatformsSettings } from '@/hooks/usePlatformsSettings'

// La pausa vive con el guardado (`usePlatformsSettings`, A2); se sigue exportando aquí.
export { PLATFORMS_SAVE_DELAY_MS } from '@/hooks/usePlatformsSettings'

interface PlatformsSectionProps {
  initialServices: number[]
  initialRegion: PlatformRegion
  isDemo?: boolean
}

export function PlatformsSection({ initialServices, initialRegion, isDemo = false }: PlatformsSectionProps) {
  const t = useTranslations('platforms')
  const regionId = useId()
  const { services, region, state, catalog, selectedHere, toggle, changeRegion } = usePlatformsSettings(
    initialServices,
    initialRegion
  )

  return (
    <section id="platforms" aria-labelledby="platforms-title" className="scroll-mt-24">
      <h2 id="platforms-title" className="text-meta font-extrabold uppercase tracking-wide text-text-tertiary mb-3">
        {t('title')}
      </h2>
      <div className="flex flex-col gap-5 rounded-bento bg-surface-default px-5 py-4 sm:px-6 sm:py-5">
        <p className="text-sm font-body text-text-tertiary">{t('hint')}</p>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <label htmlFor={regionId} className="text-sm font-semibold text-text-primary">
            {t('region')}
          </label>
          <div>
            <Select
              id={regionId}
              value={region}
              disabled={isDemo}
              onChange={changeRegion}
              options={PLATFORM_REGIONS.map((r) => ({ value: r, label: t(`regions.${r}`) }))}
            />
          </div>
        </div>

        <fieldset disabled={isDemo} className="flex flex-col gap-3 disabled:opacity-60">
          <legend className="mb-2 flex w-full flex-wrap items-baseline justify-between gap-2 text-sm font-semibold text-text-primary">
            <span>{t('groupLabel')}</span>
            <span className="text-xs font-body font-normal text-text-tertiary">{t('count', { count: selectedHere })}</span>
          </legend>
          <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {catalog.map((p) => {
              const checked = services.includes(p.id)
              return (
                <li key={p.id}>
                  <label
                    className={cn(
                      'flex min-h-11 cursor-pointer items-center gap-3 rounded-2xl bg-surface-elevated px-3 py-2.5 transition-colors',
                      checked && 'ring-2 ring-accent-pink'
                    )}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggle(p.id)}
                      className="h-5 w-5 flex-shrink-0 cursor-pointer accent-accent-pink"
                    />
                    <span className="text-sm font-bold text-text-primary">{p.name}</span>
                  </label>
                </li>
              )
            })}
          </ul>
        </fieldset>

        {isDemo ? <p className="text-sm text-text-tertiary">{t('demoLocked')}</p> : null}
        <p role="status" className="min-h-5 text-meta text-text-tertiary">
          {state === 'saving' ? t('saving') : state === 'saved' ? t('saved') : ''}
        </p>
        {state === 'error' ? <p role="alert" className="text-sm text-accent-danger">{t('error')}</p> : null}
        <p className="text-xs text-text-tertiary">{t('attribution')}</p>
      </div>
    </section>
  )
}
