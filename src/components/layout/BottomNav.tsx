'use client'

import type { MouseEvent } from 'react'
import { useTranslations } from 'next-intl'
import { Link, usePathname } from '@/i18n/navigation'
import { cn } from '@/lib/utils/index'
import { primaryNavItems, isNavActive, FOCUS_RING } from '@/components/layout/nav-shared'

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    && window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

/**
 * Barra en «Sala»: un paso de tono (`panel`) la separa del contenido, sin
 * línea; la pestaña actual va en tinta, en negrita y con una barra de 4 px
 * arriba (no solo color); las demás, en el gris secundario. Celdas
 * cuadradas, sin pastilla.
 */
const SALA_NAV = '[@media(min-width:48rem)]:hidden fixed bottom-0 inset-x-0 z-40 bg-sala-panel font-sala-text pb-[env(safe-area-inset-bottom)]'
const SALA_CELL = [
  'relative flex flex-col items-center justify-center gap-1 h-full w-full [-webkit-tap-highlight-color:transparent]',
  'transition-colors duration-sala-fast ease-sala motion-reduce:transition-none',
  'sala-pressed:bg-sala-background sala-focused:sala-focus sala-focused:!outline-offset-[-3px]',
].join(' ')
const SALA_CELL_CURRENT = 'text-sala-ink before:absolute before:top-0 before:inset-x-3 before:h-1 before:bg-sala-ink forced-colors:before:bg-[CanvasText]'

/**
 * Barra inferior de móvil: los mismos 5 destinos que `NavLinks` (DIS-9). Cada
 * celda ocupa todo el alto (64 px) y un quinto del ancho (≥ 64 px a 320).
 * Re-tocar la pestaña en la que ya estás sube al principio (MOV-7); desde una
 * subpágina (`/lists/abc`) vuelve a la raíz de la pestaña.
 *
 * Mientras está, los avisos de «Sala» (`SalaToastProvider`) suben por encima
 * de ella en móvil: `data-bottom-nav` activa `--bottom-nav-clear` en
 * globals.css (solo CSS, sin JS en todas las páginas).
 *
 * Fase 8.5 M3 (`skin="sala"`, bandera `SALA_MARCA`): la piel de «Sala», ver
 * `SALA_NAV`.
 */
export function BottomNav({ username, skin }: { username: string; skin?: 'sala' }) {
  const sala = skin === 'sala'
  const t = useTranslations('nav')
  const pathname = usePathname()

  function handleClick(e: MouseEvent<HTMLAnchorElement>, href: string) {
    if (pathname !== href) return
    e.preventDefault()
    window.scrollTo({ top: 0, behavior: prefersReducedMotion() ? 'auto' : 'smooth' })
  }

  return (
    <nav
      data-bottom-nav
      aria-label={t('primaryNav')}
      className={
        sala
          ? SALA_NAV
          : '[@media(min-width:48rem)]:hidden fixed bottom-0 inset-x-0 z-40 bg-surface-default border-t border-surface-border pb-[env(safe-area-inset-bottom)]'
      }
    >
      <ul className="flex items-stretch h-16">
        {primaryNavItems(username).map(({ key, labelKey, href, icon: Icon }) => {
          const active = isNavActive(pathname, href)
          return (
            <li key={key} className="flex-1 min-w-0">
              <Link
                href={href}
                aria-current={active ? 'page' : undefined}
                onClick={(e: MouseEvent<HTMLAnchorElement>) => handleClick(e, href)}
                className={
                  sala
                    ? cn(SALA_CELL, active ? SALA_CELL_CURRENT : 'text-sala-ink-secondary')
                    : cn(
                        'group flex flex-col items-center justify-center gap-1 h-full w-full rounded-2xl [-webkit-tap-highlight-color:transparent]',
                        FOCUS_RING,
                        'focus-visible:outline-offset-[-4px]',
                        active ? 'text-text-primary' : 'text-text-secondary'
                      )
                }
              >
                {sala ? (
                  <>
                    <Icon className="w-6 h-6" />
                    <span className={cn('text-xs leading-none truncate max-w-full', active ? 'font-bold' : 'font-medium')}>
                      {t(labelKey)}
                    </span>
                  </>
                ) : (
                  <>
                    {/* Pastilla neutra tras el icono del activo: el rosa queda para la acción. */}
                    <span
                      className={cn(
                        'flex items-center justify-center w-14 h-8 rounded-full transition-colors',
                        active ? 'bg-surface-elevated' : 'group-active:bg-surface-elevated/60'
                      )}
                    >
                      <Icon className="w-6 h-6" />
                    </span>
                    <span className={cn('text-xs leading-none truncate max-w-full px-1', active ? 'font-bold' : 'font-medium')}>
                      {t(labelKey)}
                    </span>
                  </>
                )}
              </Link>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
