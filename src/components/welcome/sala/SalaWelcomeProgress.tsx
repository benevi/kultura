'use client'

import { useTranslations } from 'next-intl'
import { cn } from '@/lib/utils/index'
import { SalaCheckIcon } from '@/components/sala/SalaCheckIcon'
import type { Step } from '@/app/[locale]/welcome/welcome-steps'

/**
 * Progreso de la bienvenida en «Sala» (En3, A20). Lo dice el texto, siempre a
 * la vista también en el móvil: «Paso 2 de 3 · Tu nombre». Los segmentos son
 * rectos y de adorno (el texto ya lo dice todo): hecho, con la marca
 * `SalaCheckIcon`; el actual, en tinta; lo que falta, en `sala-border`. No es
 * un `nav`: no tiene enlaces.
 */
/** El texto del progreso: describe el `h1` de cada paso. */
export const SALA_WELCOME_PROGRESS_ID = 'welcome-progress'

export function SalaWelcomeProgress({ steps, current }: { steps: readonly Step[]; current: number }) {
  const t = useTranslations('onboarding')
  return (
    <div data-sala-welcome-progress="" className="flex flex-col gap-3">
      <p id={SALA_WELCOME_PROGRESS_ID} className="sala-type-label">
        {t('stepOf', { current: current + 1, total: steps.length })}
        <span aria-hidden="true"> · </span>
        <span className="sr-only">: </span>
        {t(`steps.${steps[current]}`)}
      </p>
      <ol aria-hidden="true" className={cn('grid gap-2', steps.length === 3 ? 'grid-cols-3' : 'grid-cols-4')}>
        {steps.map((step, i) => (
          <li key={step} className="flex items-center gap-1.5">
            {i < current ? <SalaCheckIcon className="text-sala-ink" /> : null}
            <span
              className={cn(
                'block h-1 flex-1 forced-colors:bg-[CanvasText]',
                i <= current ? 'bg-sala-ink' : 'bg-sala-border forced-colors:bg-[GrayText]'
              )}
            />
          </li>
        ))}
      </ol>
    </div>
  )
}
