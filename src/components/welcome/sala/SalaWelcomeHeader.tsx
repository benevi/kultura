'use client'

import { useTranslations } from 'next-intl'
import { cn } from '@/lib/utils/index'
import { SalaLogo } from '@/components/sala/SalaLogo'
import { CLASES, TEXTO_SUELTO } from '@/components/sala/sala-link-classes'

/** «Saltar» en espera: atenuado y sin la marca del puntero ni de la pulsación. */
const EN_ESPERA_SUELTO = cn(
  'cursor-progress opacity-60',
  '[&>span]:sala-hover:bg-transparent [&>span]:sala-hover:text-sala-accent [&>span]:sala-hover:decoration-current',
  '[&>span]:sala-pressed:bg-transparent [&>span]:sala-pressed:text-sala-accent [&>span]:sala-pressed:decoration-current'
)

interface SalaWelcomeHeaderProps {
  /** «Saltar e ir a mi inicio»; sin él, solo el logo. */
  onSkip?: () => void
  /** Terminando: el botón se queda (con el foco) pero no hace nada (A16). */
  finishing?: boolean
}

/**
 * Cabecera de la bienvenida en «Sala» (En3): el logo D1, sin enlace (a mitad
 * del recorrido no se manda a ninguna parte), y «Saltar» discreto, como un
 * enlace suelto: nadie se queda atrapado en la bienvenida.
 */
export function SalaWelcomeHeader({ onSkip, finishing = false }: SalaWelcomeHeaderProps) {
  const t = useTranslations('onboarding')
  return (
    <header className="flex min-h-sala-target flex-wrap items-center justify-between gap-x-4 gap-y-2">
      <SalaLogo height={28} className="h-7 w-auto text-sala-ink" />
      {onSkip ? (
        <button
          type="button"
          onClick={finishing ? undefined : onSkip}
          // A16: `aria-disabled` y no `disabled`: el foco no cae a `body`.
          aria-disabled={finishing || undefined}
          className={cn(CLASES.standalone, finishing && EN_ESPERA_SUELTO)}
        >
          <span className={TEXTO_SUELTO}>{t('skipAll')}</span>
        </button>
      ) : null}
    </header>
  )
}
