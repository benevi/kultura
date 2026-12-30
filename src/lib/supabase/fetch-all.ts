/**
 * KULTURA — Leer TODAS las filas de una consulta.
 *
 * PostgREST corta cada respuesta en 1.000 filas y no avisa: una biblioteca de
 * 1.300 títulos se veía como si tuviera 1.000. Aquí la primera petición es la de
 * siempre; solo si vuelve llena se lee otra vez por páginas, con la clave única
 * al final del orden (las importaciones dejan miles de filas con la misma fecha
 * y sin ella una página repetiría o se saltaría títulos).
 */

import { createLogger } from '@/lib/logger'

const log = createLogger('supabase/fetch-all')

/** El tope por respuesta del proyecto (`max-rows`). */
export const PAGE_ROWS = 1000
/** Techo de seguridad: a partir de aquí se corta y queda registrado. */
export const MAX_ROWS = 50_000
/** Páginas pedidas a la vez. */
const PARALLEL = 4

export interface RowsResult<T> {
  data: T[] | null
  error: { message: string; code?: string } | null
}

interface Pageable extends PromiseLike<{ data: unknown; error: unknown }> {
  order(column: string): Pageable
  range(from: number, to: number): PromiseLike<{ data: unknown; error: unknown }>
}

/**
 * `build` crea la consulta (sin `limit` ni `range`) cada vez que se la llama.
 * `key`: columna única de la tabla.
 */
export async function fetchAllRows<T>(
  build: () => PromiseLike<{ data: unknown; error: unknown }>,
  { key = 'id', max = MAX_ROWS }: { key?: string; max?: number } = {}
): Promise<RowsResult<T>> {
  const first = (await build()) as RowsResult<T>
  if (first.error || !first.data || first.data.length < PAGE_ROWS) return first

  const page = (n: number) =>
    (build() as unknown as Pageable).order(key).range(n * PAGE_ROWS, (n + 1) * PAGE_ROWS - 1) as PromiseLike<RowsResult<T>>
  const rows: T[] = []
  const pages = Math.ceil(max / PAGE_ROWS)
  for (let n = 0; n < pages; n += PARALLEL) {
    const batch = await Promise.all(Array.from({ length: Math.min(PARALLEL, pages - n) }, (_, i) => page(n + i)))
    for (const res of batch) {
      if (res.error) return { data: null, error: res.error }
      rows.push(...(res.data ?? []))
      if ((res.data?.length ?? 0) < PAGE_ROWS) return { data: rows, error: null }
    }
  }
  log.error('lectura cortada por el techo de filas', { max })
  return { data: rows, error: null }
}
