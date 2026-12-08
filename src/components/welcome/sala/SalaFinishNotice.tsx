'use client'

import { forwardRef } from 'react'
import { useTranslations } from 'next-intl'
import { SalaButton } from '@/components/sala/SalaButton'
import { SalaNotice } from '@/components/sala/SalaNotice'

/**
 * A12 en «Sala»: no se ha podido guardar el final de la bienvenida. Se dice y
 * se puede seguir igual (se volverá a ofrecer al entrar).
 */
export const SalaFinishNotice = forwardRef<HTMLDivElement, { onContinue: () => void }>(function SalaFinishNotice(
  { onContinue },
  ref
) {
  const t = useTranslations('onboarding')
  return (
    <div ref={ref}>
      <SalaNotice
        tone="error"
        action={
          <SalaButton variant="secondary" onClick={onContinue}>
            {t('finishAnyway')}
          </SalaButton>
        }
      >
        {t('finishError')}
      </SalaNotice>
    </div>
  )
})
