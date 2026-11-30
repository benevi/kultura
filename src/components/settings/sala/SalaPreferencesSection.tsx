'use client'

// ============================================================
// KULTURA — Ajustes en «Sala» › Preferencias (fase 8.5 A2, SALA_AJUSTES)
//
// - Idioma: el segmentado de «Sala» (el mismo dibujo que `LanguageSwitcher
//   skin="sala"`): marco de tinta, botones de 48 px con `aria-pressed` y el
//   nombre en su idioma (`lang`). El pulsado es el de la URL (B2). Al elegir,
//   guarda `preferred_locale` y cambia la URL a la vez ([P2]); quien pinta
//   decide (`onLocale`, que pasa por el aviso de perfil sin guardar).
// - Escala de notas: `SalaRadioGroup`; se guarda sola, como hoy
//   (`handleRatingScale`), con su estado en una región que ya estaba.
// ============================================================

import { useLocale, useTranslations } from 'next-intl'
import { cn } from '@/lib/utils/index'
import { SalaNotice } from '@/components/sala/SalaNotice'
import { SalaRadio, SalaRadioGroup } from '@/components/sala/SalaRadioGroup'
import type { RatingScale } from '@/types/library'

const LOCALES = ['es', 'en'] as const
/** Nombre de cada idioma en su propio idioma (no se traduce). */
const ENDONYMS: Record<(typeof LOCALES)[number], string> = { es: 'Español', en: 'English' }

type Props = {
  languageState: 'idle' | 'saving' | 'error'
  onLocale: (next: string) => void
  ratingScale: RatingScale | null
  scaleState: 'idle' | 'saving' | 'saved' | 'error'
  handleRatingScale: (next: string) => void
}

export function SalaPreferencesSection({ languageState, onLocale, ratingScale, scaleState, handleRatingScale }: Props) {
  const t = useTranslations('settings')
  const locale = useLocale()
  const saving = languageState === 'saving'

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-3">
        <span id="sala-language-label" className="sala-type-label">
          {t('language')}
        </span>
        <span id="sala-language-hint" className="sala-type-small text-sala-ink-secondary">
          {t('sala.languageHint')}
        </span>
        <div
          role="group"
          aria-labelledby="sala-language-label"
          aria-describedby="sala-language-hint"
          aria-busy={saving || undefined}
          className={cn('flex w-fit border-2 border-sala-ink', saving && 'opacity-60')}
        >
          {LOCALES.map((loc) => {
            const active = loc === locale
            return (
              <button
                key={loc}
                type="button"
                lang={loc}
                aria-pressed={active}
                disabled={saving}
                onClick={() => onLocale(loc)}
                className={cn(
                  'min-h-sala-target min-w-sala-target px-4 sala-type-label',
                  'transition-colors duration-sala-fast ease-sala motion-reduce:transition-none',
                  'sala-focused:sala-focus',
                  active ? 'bg-sala-ink text-sala-background' : 'text-sala-ink sala-hover:bg-sala-panel'
                )}
              >
                {ENDONYMS[loc]}
              </button>
            )
          })}
        </div>
        <div role="status" data-sala-settings-notice="language">
          {saving ? (
            <p className="sala-type-small text-sala-ink-secondary">{t('sala.languageSaving')}</p>
          ) : languageState === 'error' ? (
            <SalaNotice tone="error" live="off">
              {t('sala.languageError')}
            </SalaNotice>
          ) : null}
        </div>
      </div>

      {ratingScale !== null ? (
        <div className="flex flex-col gap-3">
          <SalaRadioGroup
            legend={t('ratingScale')}
            hint={t('ratingScaleHint')}
            name="sala-rating-scale"
            value={ratingScale}
            onChange={handleRatingScale}
          >
            <SalaRadio value="stars" label={t('ratingScaleStars')} />
            <SalaRadio value="ten" label={t('ratingScaleTen')} />
          </SalaRadioGroup>
          <div role="status" data-sala-settings-notice="rating-scale">
            {scaleState === 'saved' ? (
              <p className="sala-type-small text-sala-ink-secondary">{t('ratingScaleSaved')}</p>
            ) : scaleState === 'error' ? (
              <SalaNotice tone="error" live="off">
                {t('ratingScaleError')}
              </SalaNotice>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  )
}
