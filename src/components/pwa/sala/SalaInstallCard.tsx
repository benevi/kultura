'use client'

// ============================================================
// KULTURA — Aviso «Instala KULTURA» en «Sala» (bandera SALA_MARCA)
// Solo la tarjeta: cuándo sale, el foco, Escape y la instalación siguen en
// `InstallPrompt`, que la carga con `next/dynamic` (`SalaInstallCardLazy`).
// Con la bandera apagada no se descargan ni su código ni sus hojas.
//
// Bloque plano con borde de tinta, el símbolo de «Sala» y botones de 48 px,
// que se parten en dos filas si no caben (320 px, letra grande).
// ============================================================

import '@/styles/sala/tokens.css'
import '@/styles/sala/fonts.css'

import type { FocusEventHandler, KeyboardEventHandler, ReactNode, RefObject } from 'react'
import { SalaButton } from '@/components/sala/SalaButton'
import { SalaLogo } from '@/components/sala/SalaLogo'
import type { InstallLabels } from '../InstallPrompt'

export interface SalaInstallCardProps {
  cardRef: RefObject<HTMLElement | null>
  titleId: string
  labels: InstallLabels
  ios: boolean
  onInstall: () => void
  onLater: () => void
  onKeyDown: KeyboardEventHandler<HTMLElement>
  onFocus: FocusEventHandler<HTMLElement>
}

function Step({ path, children }: { path: string; children: ReactNode }) {
  return (
    <li className="flex items-start gap-2">
      <svg
        aria-hidden="true"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="square"
        className="mt-0.5 h-5 w-5 shrink-0"
      >
        <path d={path} />
      </svg>
      <span className="min-w-0">{children}</span>
    </li>
  )
}

export function SalaInstallCard({ cardRef, titleId, labels, ios, onInstall, onLater, onKeyDown, onFocus }: SalaInstallCardProps) {
  return (
    <aside
      ref={cardRef}
      aria-labelledby={titleId}
      data-testid="install-prompt"
      data-sala-install=""
      onKeyDown={onKeyDown}
      onFocus={onFocus}
      className="fixed inset-x-4 bottom-[calc(1rem+var(--bottom-nav-clear,0px)+env(safe-area-inset-bottom))] z-40 border-2 border-sala-ink bg-sala-panel p-4 font-sala-text text-sala-ink md:inset-x-auto md:bottom-4 md:left-4 md:w-96"
    >
      <div className="flex items-start gap-4">
        {/* Adorno: el título ya dice qué se instala. */}
        <span aria-hidden="true" className="shrink-0">
          <SalaLogo variant="symbol" height={40} />
        </span>
        <div className="min-w-0 flex-1">
          <h2 id={titleId} className="sala-type-label [overflow-wrap:anywhere]">
            {ios ? labels.iosTitle : labels.title}
          </h2>
          {ios ? (
            <ol className="mt-2 flex flex-col gap-2 sala-type-small">
              <Step path="M12 3v12M7 8l5-5 5 5M5 13v8h14v-8">{labels.iosStepShare}</Step>
              <Step path="M4 4h16v16H4zM12 8v8M8 12h8">{labels.iosStepAdd}</Step>
            </ol>
          ) : (
            <p className="mt-1 sala-type-small">{labels.body}</p>
          )}
        </div>
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        {ios ? (
          <SalaButton variant="primary" onClick={onLater} className="flex-1">
            {labels.iosDone}
          </SalaButton>
        ) : (
          <>
            <SalaButton variant="secondary" onClick={onLater} className="flex-1">
              {labels.later}
            </SalaButton>
            <SalaButton variant="primary" onClick={onInstall} className="flex-1">
              {labels.action}
            </SalaButton>
          </>
        )}
      </div>
    </aside>
  )
}
