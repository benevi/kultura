'use client'

// ============================================================
// KULTURA — /suggestions en «Sala» (fase 8.5, bandera SALA_AJUSTES)
// El mismo formulario (`useSuggestionForm`, `/api/suggestions`) con las piezas
// de «Sala», en la columna de Ajustes. Los errores los enlaza cada campo; el
// foco y la cuenta, `SalaForm`. Al enviarlo, el formulario deja su sitio al
// aviso, que recibe el foco y se anuncia.
//
// Solo se carga con `next/dynamic` (`SalaSuggestionsLazy`): con la bandera
// apagada no se descargan ni su código ni sus hojas.
// ============================================================

import '@/styles/sala/tokens.css'
import '@/styles/sala/fonts.css'

import { useEffect, useRef } from 'react'
import { useTranslations } from 'next-intl'
import { DESCRIPTION_MAX, SUBJECT_MAX, SUGGESTION_TYPES, useSuggestionForm } from '@/hooks/useSuggestionForm'
import { SalaButton } from '@/components/sala/SalaButton'
import { SalaForm } from '@/components/sala/SalaForm'
import { SalaInput } from '@/components/sala/SalaInput'
import { SalaNotice } from '@/components/sala/SalaNotice'
import { SalaTextarea } from '@/components/sala/SalaTextarea'
import { SalaToggleButton } from '@/components/sala/SalaToggleButton'

export function SalaSuggestions() {
  const t = useTranslations('suggestions')
  const tSettings = useTranslations('settings')
  const form = useSuggestionForm()
  const successRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (form.status === 'success') successRef.current?.focus()
  }, [form.status])

  return (
    <main data-sala-suggestions="" className="page-grid [&>*]:max-w-[720px] py-6 font-sala-text text-sala-ink md:py-8">
      <div className="flex flex-col gap-8">
        <div>
          <h1 className="sala-type-heading [overflow-wrap:anywhere]">{t('title')}</h1>
          <p className="mt-3 max-w-prose sala-type-text">{t('subtitle')}</p>
        </div>

        {form.status === 'success' ? (
          <SalaNotice
            ref={successRef}
            tabIndex={-1}
            tone="success"
            title={t('success')}
            className="sala-focused:sala-focus"
            action={
              <SalaButton variant="secondary" onClick={form.reset}>
                {t('newFeedback')}
              </SalaButton>
            }
          >
            {t('successHint')}
          </SalaNotice>
        ) : (
          <SalaForm
            onSubmit={form.handleSubmit}
            errorSummary={(count) => tSettings('sala.formErrors', { count })}
            className="flex flex-col gap-6"
          >
            <fieldset className="m-0 min-w-0 border-0 p-0">
              <legend className="mb-3 p-0 sala-type-label">{t('typeLabel')}</legend>
              <div className="flex flex-wrap gap-2">
                {SUGGESTION_TYPES.map(({ value, labelKey }) => (
                  <SalaToggleButton key={value} pressed={form.type === value} onClick={() => form.setType(value)}>
                    {t(labelKey)}
                  </SalaToggleButton>
                ))}
              </div>
            </fieldset>

            <SalaInput
              label={t('subjectLabel')}
              hint={t('subjectPlaceholder')}
              error={form.fieldErrors.subject}
              value={form.subject}
              onChange={(e) => form.setSubject(e.target.value)}
              maxLength={SUBJECT_MAX}
              aria-required="true"
            />

            <SalaTextarea
              label={t('descriptionLabel')}
              hint={t('descriptionPlaceholder')}
              error={form.fieldErrors.description}
              value={form.description}
              onChange={(e) => form.setDescription(e.target.value)}
              maxLength={DESCRIPTION_MAX}
              rows={6}
              counter={(count, max) => t('charCount', { count, max })}
              aria-required="true"
            />

            {/* Montada siempre: el fallo del envío se anuncia al entrar. */}
            <div role="alert">
              {form.status === 'error' && form.errorKey ? (
                <SalaNotice tone="error" live="off">
                  {t(form.errorKey)}
                </SalaNotice>
              ) : null}
            </div>

            <div>
              <SalaButton type="submit" variant="primary" loading={form.status === 'sending'} loadingLabel={t('submitting')}>
                {t('submit')}
              </SalaButton>
            </div>
          </SalaForm>
        )}
      </div>
    </main>
  )
}
