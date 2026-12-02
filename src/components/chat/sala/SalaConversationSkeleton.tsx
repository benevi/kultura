'use client'

// ============================================================
// KULTURA — El esqueleto de una conversación en «Sala» (fase 8.5 C3, `loading.tsx`)
// La forma de lo que llega, con las medidas de `SalaConversation`: la cabecera
// (volver, avatar, nombre, «Opciones»), el hueco de los mensajes y el campo de
// escribir. Late tres veces y se queda quieto (biblia §6); con movimiento
// reducido, quieto desde el principio. La carga se anuncia una vez.
// Tampoco lleva el pie del armazón (`chat.css`).
//
// Se carga con `next/dynamic` (`SalaConversationSkeletonLazy`).
// ============================================================

import '@/styles/sala/tokens.css'
import '@/styles/sala/fonts.css'
import '@/styles/sala/chat.css'

const ESPERA = 'animate-sala-wait motion-reduce:animate-none'
const LINEA = 'block forced-colors:border forced-colors:border-[GrayText]'

export function SalaConversationSkeleton({ loadingLabel }: { loadingLabel: string }) {
  return (
    <main
      data-sala-chat-conversation-skeleton=""
      data-sala-chat-full=""
      aria-busy="true"
      className="page-grid max-md:px-0 [&>*]:max-w-2xl font-sala-text text-sala-ink"
    >
      <p role="status" className="sr-only">
        {loadingLabel}
      </p>
      <div
        aria-hidden="true"
        className={`flex h-[calc(100dvh-var(--app-header-h)-4rem-env(safe-area-inset-bottom))] flex-col md:h-[calc(100dvh-var(--app-header-h))] ${ESPERA}`}
      >
        <div className="flex min-h-16 items-center gap-3 border-b-2 border-sala-border bg-sala-panel px-2 py-2 sm:px-4">
          <span className="h-12 w-12 shrink-0" />
          <span className={`${LINEA} h-8 w-8 shrink-0 rounded-full bg-sala-background`} />
          <span className={`${LINEA} h-4 w-32 max-w-full flex-1 bg-sala-background sm:flex-none`} />
          <span className={`${LINEA} ml-auto h-12 w-28 shrink-0 bg-sala-background`} />
        </div>
        <div className="flex-1" />
        <div className="flex items-center gap-2 border-t border-surface-border bg-surface-default px-4 py-3">
          <span className={`${LINEA} h-11 flex-1 rounded-full bg-sala-panel`} />
          <span className={`${LINEA} h-11 w-11 shrink-0 rounded-full bg-sala-panel`} />
        </div>
      </div>
    </main>
  )
}
