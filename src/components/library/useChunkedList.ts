'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

/** Títulos por tanda: divisible por 2, 3, 4, 5 y 6 columnas, para acabar en fila llena. */
export const CHUNK_SIZE = 120

/**
 * Pinta una lista larga por tandas. Filtros, orden y contadores siguen usando
 * la lista entera; solo se limita cuántas tarjetas hay en la página (con miles
 * de títulos el HTML pesaba varios MB). Tras «Mostrar más», el foco pasa a la
 * primera tarjeta nueva: el botón queda debajo de todas ellas.
 */
export function useChunkedList<T>(items: T[], size = CHUNK_SIZE) {
  const [limit, setLimit] = useState(size)
  const ref = useRef<HTMLDivElement>(null)
  const focusFrom = useRef<number | null>(null)
  const visible = useMemo(() => (items.length > limit ? items.slice(0, limit) : items), [items, limit])

  const showMore = useCallback(() => {
    focusFrom.current = limit
    setLimit(limit + size)
  }, [limit, size])

  useEffect(() => {
    if (focusFrom.current === null) return
    const card = ref.current?.querySelectorAll('li')[focusFrom.current]
    focusFrom.current = null
    card?.querySelector<HTMLElement>('a[href]')?.focus()
  }, [visible])

  return { ref, visible, hasMore: visible.length < items.length, showMore }
}
