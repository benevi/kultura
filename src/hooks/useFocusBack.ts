import { useEffect, useRef } from 'react'

/**
 * Para un editor en línea que sustituye al botón que lo abre: al cerrarse
 * (cancelar o guardar), el botón vuelve a aparecer y recupera el foco, en vez
 * de perderse en `body` (WCAG 2.4.3). Se pone en el `ref` de ese botón.
 */
export function useFocusBack<T extends HTMLElement>(open: boolean) {
  const opener = useRef<T>(null)
  const wasOpen = useRef(open)
  useEffect(() => {
    if (wasOpen.current && !open) opener.current?.focus()
    wasOpen.current = open
  }, [open])
  return opener
}
