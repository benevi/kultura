/** PostgREST corta en 1.000 filas sin avisar: `fetchAllRows` lee el resto. */
import { describe, it, expect, vi } from 'vitest'
import { fetchAllRows } from '@/lib/supabase/fetch-all'

/** Consulta de mentira con `total` filas y el tope de 1.000 por respuesta. */
function table(total: number, failFrom = Infinity) {
  const rows = Array.from({ length: total }, (_, i) => ({ id: i }))
  const order = vi.fn()
  const range = vi.fn((from: number, to: number) =>
    Promise.resolve(from >= failFrom ? { data: null, error: { message: 'x' } } : { data: rows.slice(from, Math.min(to + 1, from + 1000)), error: null })
  )
  const build = vi.fn(() => {
    const q = {
      order: (c: string) => (order(c), q),
      range,
      then: (ok: (v: unknown) => unknown) => Promise.resolve({ data: rows.slice(0, 1000), error: null }).then(ok),
    }
    return q as unknown as PromiseLike<{ data: unknown; error: unknown }>
  })
  return { build, order, range }
}

describe('fetchAllRows', () => {
  it('con menos de 1.000 filas hace una sola petición, la de siempre', async () => {
    const t = table(999)
    expect((await fetchAllRows(t.build)).data).toHaveLength(999)
    expect(t.build).toHaveBeenCalledTimes(1)
    expect(t.range).not.toHaveBeenCalled()
  })

  it.each([1000, 1300, 4000, 9500])('con %i filas las trae todas, una vez cada una y con la clave en el orden', async (total) => {
    const t = table(total)
    const { data } = await fetchAllRows<{ id: number }>(t.build)
    expect(new Set(data!.map((r) => r.id)).size).toBe(total)
    expect(data).toHaveLength(total)
    expect(t.order).toHaveBeenCalledWith('id')
  })

  it('si falla una página devuelve el error, no media lista', async () => {
    const res = await fetchAllRows(table(3000, 2000).build)
    expect(res).toEqual({ data: null, error: { message: 'x' } })
  })

  it('respeta el techo', async () => {
    expect((await fetchAllRows(table(9000).build, { max: 2000 })).data).toHaveLength(2000)
  })
})
