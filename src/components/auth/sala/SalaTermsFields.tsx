'use client'

// ============================================================
// KULTURA — Casilla de edad y términos con la primera capa del art. 13, en
// «Sala» (SEG-7, A23). La usan el alta por correo (En1) y la bienvenida de
// quien entra con Google (En3).
// ============================================================

import { forwardRef, type ReactNode } from 'react'
import { useTranslations } from 'next-intl'
import { Link } from '@/i18n/navigation'
import { SalaCheckbox } from '@/components/sala/SalaCheckbox'
import { CLASES } from '@/components/sala/sala-link-classes'

interface SalaTermsFieldsProps {
  id: string
  checked: boolean
  onChange: (checked: boolean) => void
  /** Mensaje de error (casilla obligatoria sin marcar). */
  error?: string
}

/**
 * Los enlaces abren otra pestaña para no perder lo escrito, y lo dicen a quien
 * no ve la pantalla (A39). La primera capa va justo después, antes del botón
 * que crea la cuenta o la deja usar.
 */
export const SalaTermsFields = forwardRef<HTMLInputElement, SalaTermsFieldsProps>(function SalaTermsFields(
  { id, checked, onChange, error },
  ref
) {
  const tAuth = useTranslations('auth')
  const newTab = <span className="sr-only"> {tAuth('newTab')}</span>
  const otraPestana = (href: '/terms' | '/privacy') =>
    function EnlaceOtraPestana(chunks: ReactNode) {
      return (
        <Link href={href} target="_blank" rel="noopener" className={CLASES.inline}>
          {chunks}
          {newTab}
        </Link>
      )
    }

  return (
    <>
      <SalaCheckbox
        ref={ref}
        id={id}
        name="terms"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        error={error}
        required
        label={tAuth.rich('termsLabel', { terms: otraPestana('/terms'), privacy: otraPestana('/privacy') })}
      />
      <p data-first-layer className="sala-type-small text-sala-ink-secondary">
        {tAuth.rich('privacyFirstLayer', { privacy: otraPestana('/privacy') })}
      </p>
    </>
  )
})
