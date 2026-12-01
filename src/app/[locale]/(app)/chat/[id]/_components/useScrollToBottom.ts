import { useCallback, useRef } from 'react'

/** Distancia al final (px) por debajo de la cual se sigue la conversación. */
const NEAR_BOTTOM = 120

/**
 * Marca del final de la conversación y desplazamiento hasta ella.
 * C0c (fase 8.5): se desplaza solo la lista de mensajes (su contenedor),
 * nunca la ventana: `scrollIntoView` movía también la página y la cabecera
 * de la conversación se quedaba oculta bajo la fija.
 * ACC-19: el desplazamiento suave respeta `prefers-reduced-motion`.
 */
export function useScrollToBottom() {
  const bottomRef = useRef<HTMLDivElement>(null)

  const scrollToBottom = useCallback(() => {
    const list = bottomRef.current?.parentElement
    if (!list) return
    const reduce =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    // Sin `scrollTo` (navegadores viejos, jsdom): salto directo al final.
    if (typeof list.scrollTo !== 'function') {
      list.scrollTop = list.scrollHeight
      return
    }
    list.scrollTo({ top: list.scrollHeight, behavior: reduce ? 'auto' : 'smooth' })
  }, [])

  /** ¿Está la lista al final (o casi)? Si no, quien lee arriba no se mueve. */
  const isNearBottom = useCallback(() => {
    const list = bottomRef.current?.parentElement
    if (!list) return true
    return list.scrollHeight - list.scrollTop - list.clientHeight < NEAR_BOTTOM
  }, [])

  return { bottomRef, scrollToBottom, isNearBottom }
}
