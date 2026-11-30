'use client'

// ============================================================
// KULTURA — Ajustes en «Sala» › Plataformas (fase 8.5 A2, SALA_AJUSTES)
//
// El catálogo con `SalaSelect` y una `SalaCheckbox` por plataforma (48 px, en
// rejilla). Mismo guardado que hoy (`usePlatformsSettings`: pausa corta,
// `keepalive` al salir, vuelta atrás si falla). Cuántas hay marcadas va fuera
// de la leyenda, junto al estado: se anuncia al cambiar y no se repite al
// entrar en cada casilla. La demo lo ve pero no lo cambia. Atribución de
// JustWatch/TMDB igual que hoy.
// ============================================================

import { useTranslations } from 'next-intl'
import { SalaCheckbox } from '@/components/sala/SalaCheckbox'
import { SalaNotice } from '@/components/sala/SalaNotice'
import { SalaSelect } from '@/components/sala/SalaSelect'
import { usePlatformsSettings } from '@/hooks/usePlatformsSettings'
import { PLATFORM_REGIONS, type PlatformRegion } from '@/lib/platforms/platforms'

type Props = {
  initialServices: number[]
  initialRegion: PlatformRegion
  isDemo: boolean
}

export function SalaPlatformsSection({ initialServices, initialRegion, isDemo }: Props) {
  const t = useTranslations('platforms')
  const p = usePlatformsSettings(initialServices, initialRegion)

  return (
    <div className="flex flex-col gap-6" data-sala-platforms="">
      <p className="sala-type-text text-sala-ink-secondary">{t('hint')}</p>

      <SalaSelect
        id="sala-platforms-region"
        label={t('region')}
        value={p.region}
        disabled={isDemo}
        onChange={(e) => p.changeRegion(e.target.value)}
        fieldClassName="max-w-[20rem]"
      >
        {PLATFORM_REGIONS.map((r) => (
          <option key={r} value={r}>
            {t(`regions.${r}`)}
          </option>
        ))}
      </SalaSelect>

      <fieldset disabled={isDemo} className="m-0 min-w-0 border-0 p-0">
        <legend className="mb-3 p-0 sala-type-label">{t('groupLabel')}</legend>
        <ul className="grid grid-cols-1 gap-x-6 gap-y-1 min-[360px]:grid-cols-2 sm:grid-cols-3">
          {p.catalog.map((platform) => (
            <li key={platform.id}>
              <SalaCheckbox
                label={platform.name}
                checked={p.services.includes(platform.id)}
                onChange={() => p.toggle(platform.id)}
                disabled={isDemo}
              />
            </li>
          ))}
        </ul>
      </fieldset>

      {isDemo ? <p className="sala-type-small text-sala-ink-secondary">{t('demoLocked')}</p> : null}

      <div role="status" data-sala-settings-notice="platforms" className="flex flex-col gap-2">
        <p className="sala-type-small text-sala-ink-secondary">
          {t('count', { count: p.selectedHere })}
          {p.state === 'saving' ? ` · ${t('saving')}` : p.state === 'saved' ? ` · ${t('saved')}` : ''}
        </p>
        {p.state === 'error' ? (
          <SalaNotice tone="error" live="off">
            {t('error')}
          </SalaNotice>
        ) : null}
      </div>

      <p className="sala-type-small text-sala-ink-secondary">{t('attribution')}</p>
    </div>
  )
}
