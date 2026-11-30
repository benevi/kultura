'use client'

// ============================================================
// KULTURA — Ajustes en «Sala» › Privacidad (fase 8.5 A2, SALA_AJUSTES)
//
// «Quién ve tu biblioteca» con `SalaRadioGroup`: las tres opciones con sus
// ayudas de hoy. Se guarda al elegir ([P3], B5); si falla, vuelve a la de
// antes y lo dice. Las etiquetas son las que cita `/privacy` («Cualquiera con
// cuenta», «Solo mis amigos», «Solo yo»): no se cambian sin cambiar `/privacy`.
// ============================================================

import { useState } from 'react'
import { useTranslations } from 'next-intl'
import { LIBRARY_VISIBILITIES, isLibraryVisibility, type LibraryVisibility } from '@/lib/account/identity'
import { updateSettings } from '@/lib/settings/client'
import { SalaNotice } from '@/components/sala/SalaNotice'
import { SalaRadio, SalaRadioGroup } from '@/components/sala/SalaRadioGroup'

export function SalaPrivacySection({ initialVisibility }: { initialVisibility: LibraryVisibility }) {
  const t = useTranslations('settings')
  const [visibility, setVisibility] = useState<LibraryVisibility>(initialVisibility)
  const [state, setState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle')

  async function change(next: string) {
    if (!isLibraryVisibility(next) || next === visibility) return
    const previous = visibility
    setVisibility(next)
    setState('saving')
    try {
      await updateSettings({ library_visibility: next })
      setState('saved')
    } catch {
      setVisibility(previous)
      setState('error')
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <SalaRadioGroup
        legend={t('libraryVisibility')}
        hint={t('libraryVisibilityHint')}
        name="sala-library-visibility"
        value={visibility}
        onChange={(v) => void change(v)}
      >
        {LIBRARY_VISIBILITIES.map((option) => (
          <SalaRadio key={option} value={option} label={t(`visibility.${option}`)} hint={t(`visibility.${option}Hint`)} />
        ))}
      </SalaRadioGroup>
      <div role="status" data-sala-settings-notice="privacy">
        {state === 'saved' ? (
          <p className="sala-type-small text-sala-ink-secondary">
            {t('sala.visibilitySaved', { option: t(`visibility.${visibility}`) })}
          </p>
        ) : state === 'error' ? (
          <SalaNotice tone="error" live="off">
            {t('sala.visibilityError')}
          </SalaNotice>
        ) : null}
      </div>
    </div>
  )
}
