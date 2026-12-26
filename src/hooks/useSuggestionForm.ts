'use client'

// KULTURA — Estado y envío del formulario de /suggestions. Lo comparten
// `SuggestionsForm` (el de hoy) y `SalaSuggestions` («Sala», SALA_AJUSTES).

import { useState } from 'react'
import { useTranslations } from 'next-intl'
import { ApiError, apiFetch } from '@/lib/api/client'

export type SuggestionType = 'bug' | 'feature' | 'improvement' | 'other'

/** En el orden en que se enseñan, con la clave de su texto. */
export const SUGGESTION_TYPES = [
  { value: 'feature', labelKey: 'typeFeature' },
  { value: 'improvement', labelKey: 'typeImprovement' },
  { value: 'bug', labelKey: 'typeBug' },
  { value: 'other', labelKey: 'typeOther' },
] as const satisfies ReadonlyArray<{ value: SuggestionType; labelKey: string }>

const SUBJECT_MIN = 3
const DESCRIPTION_MIN = 10
export const SUBJECT_MAX = 120
export const DESCRIPTION_MAX = 2000

export interface SuggestionErrors {
  subject?: string
  description?: string
}

/** `onInvalid`: a dónde llevar el foco cuando hay campos por corregir. */
export function useSuggestionForm(onInvalid?: (errors: SuggestionErrors) => void) {
  const t = useTranslations('suggestions')
  const [type, setType] = useState<SuggestionType>('feature')
  const [subject, setSubjectValue] = useState('')
  const [description, setDescriptionValue] = useState('')
  const [status, setStatus] = useState<'idle' | 'sending' | 'success' | 'error'>('idle')
  const [errorKey, setErrorKey] = useState<'error' | 'errorRateLimit' | null>(null)
  const [fieldErrors, setFieldErrors] = useState<SuggestionErrors>({})

  function setSubject(value: string) {
    setSubjectValue(value)
    if (fieldErrors.subject && value.trim().length >= SUBJECT_MIN) {
      setFieldErrors((f) => ({ ...f, subject: undefined }))
    }
  }

  function setDescription(value: string) {
    setDescriptionValue(value)
    if (fieldErrors.description && value.trim().length >= DESCRIPTION_MIN) {
      setFieldErrors((f) => ({ ...f, description: undefined }))
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (status === 'sending') return
    const s = subject.trim()
    const d = description.trim()
    const errors: SuggestionErrors = {}
    if (s.length < SUBJECT_MIN) errors.subject = t('errorSubjectShort')
    if (d.length < DESCRIPTION_MIN) errors.description = t('errorDescriptionShort')
    setFieldErrors(errors)
    if (errors.subject || errors.description) {
      setErrorKey(null)
      setStatus('idle')
      onInvalid?.(errors)
      return
    }
    setStatus('sending')
    setErrorKey(null)
    try {
      await apiFetch<null>('/api/suggestions', {
        method: 'POST',
        json: { type, subject: s, description: d },
      })
      setStatus('success')
    } catch (err) {
      setErrorKey(err instanceof ApiError && err.code === 'rate_limited' ? 'errorRateLimit' : 'error')
      setStatus('error')
    }
  }

  function reset() {
    setStatus('idle')
    setSubjectValue('')
    setDescriptionValue('')
    setFieldErrors({})
  }

  return { type, setType, subject, setSubject, description, setDescription, status, errorKey, fieldErrors, handleSubmit, reset }
}
