// El tope de la biblioteca se aplica con lo que está en curso delante.
import { describe, expect, it } from 'vitest'
import { CALENDAR_LIBRARY_LIMIT, readCalendarCandidates } from '@/lib/calendar/data'
import { chained, fakeSupabase, opsOf } from '../plataformas-listas/fake-supabase'

describe('readCalendarCandidates', () => {
  it('ordena por estado y después por fecha, antes de cortar', async () => {
    const client = fakeSupabase({ tables: { user_media: [{ data: [], error: null }] } })
    await readCalendarCandidates(client as never, 'u1')
    expect(opsOf(client, 'user_media', 'order').map((o) => o.args)).toEqual([
      ['status', { ascending: true }],
      ['updated_at', { ascending: false }],
    ])
    expect(opsOf(client, 'user_media', 'limit')[0].args).toEqual([CALENDAR_LIBRARY_LIMIT])
    expect(chained(client, 'user_media', 'order', 'limit')).toBe(true)
  })
})
