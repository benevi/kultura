// ============================================================
// Fase 8.5 Av0f — plazos de conservación del cron diario (A6; Q6–Q8).
// Qué borra cada paso, con qué corte, y que un fallo no para los demás.
// ============================================================

import { describe, it, expect, vi } from 'vitest'
import {
  emailSendsCutoffWeek,
  purgeRetention,
  NOTIFICATIONS_KEEP_DAYS,
  OPTIN_REQUESTS_KEEP_DAYS,
  READ_NOTIFICATIONS_KEEP_DAYS,
} from '@/app/api/cron/daily/retention'

vi.mock('@/lib/logger', () => ({ createLogger: () => ({ error: vi.fn(), warn: vi.fn(), info: vi.fn() }) }))

type Call = { table: string; count?: string; filters: [string, string, string][] }

function fakeAdmin(results: Record<string, { count: number | null; error: { code?: string } | null } | Error> = {}) {
  const calls: Call[] = []
  const admin = {
    from(table: string) {
      const call: Call = { table, filters: [] }
      const q = {
        delete(opts?: { count?: string }) {
          call.count = opts?.count
          calls.push(call)
          return q
        },
        eq(col: string, v: string) {
          call.filters.push(['eq', col, v])
          return q
        },
        lt(col: string, v: string) {
          call.filters.push(['lt', col, v])
          const key = `${table}.${col}`
          const r = results[key] ?? { count: 1, error: null }
          return r instanceof Error ? Promise.reject(r) : Promise.resolve(r)
        },
      }
      return q
    },
  }
  return { admin, calls }
}

const NOW = new Date('2026-12-14T03:00:00Z') // lunes, semana 2026-W51
const ago = (days: number) => new Date(NOW.getTime() - days * 86_400_000).toISOString()

describe('purgeRetention', () => {
  it('borra con los cortes acordados y cuenta lo borrado', async () => {
    const { admin, calls } = fakeAdmin({ 'email_sends.period': { count: 4, error: null } })
    const r = await purgeRetention(admin as never, NOW)
    expect(r.status).toBe('done')
    expect(r.emailSends).toEqual({ status: 'done', deleted: 4 })
    expect(calls).toEqual([
      { table: 'email_sends', count: 'exact', filters: [['eq', 'kind', 'weekly'], ['lt', 'period', '2026-W38']] },
      { table: 'email_optin_requests', count: 'exact', filters: [['lt', 'created_at', ago(OPTIN_REQUESTS_KEEP_DAYS)]] },
      { table: 'notifications', count: 'exact', filters: [['lt', 'read_at', ago(READ_NOTIFICATIONS_KEEP_DAYS)]] },
      { table: 'notifications', count: 'exact', filters: [['lt', 'created_at', ago(NOTIFICATIONS_KEEP_DAYS)]] },
    ])
  })

  it('13 semanas de email_sends, también al cambiar de año (semana ISO como texto)', () => {
    expect(emailSendsCutoffWeek(NOW)).toBe('2026-W38')
    expect(emailSendsCutoffWeek(new Date('2027-02-01T03:00:00Z'))).toBe('2026-W45')
    // 2026 tiene semana 53: el corte puede caer en ella.
    expect(emailSendsCutoffWeek(new Date('2027-03-31T10:00:00Z'))).toBe('2026-W53')
    // Comparar como texto funciona porque el formato lleva ceros.
    expect('2026-W09' < '2026-W38').toBe(true)
    expect('2025-W52' < '2026-W01').toBe(true)
  })

  it('una tabla que aún no existe no es un error; uno de verdad sí, y los demás pasos siguen', async () => {
    const { admin, calls } = fakeAdmin({
      'email_sends.period': { count: null, error: { code: 'PGRST205' } },
      'email_optin_requests.created_at': { count: null, error: { code: '57014' } },
      'notifications.read_at': new Error('red caída'),
    })
    const r = await purgeRetention(admin as never, NOW)
    expect(r.emailSends).toEqual({ status: 'skipped' })
    expect(r.optinRequests).toEqual({ status: 'error' })
    expect(r.readNotifications).toEqual({ status: 'error' })
    expect(r.oldNotifications).toEqual({ status: 'done', deleted: 1 })
    expect(r.status).toBe('error')
    expect(calls).toHaveLength(4)
  })

  it('no toca email_consent_events (Q8: mientras exista la cuenta)', async () => {
    const { admin, calls } = fakeAdmin()
    await purgeRetention(admin as never, NOW)
    expect(calls.map((c) => c.table)).not.toContain('email_consent_events')
  })
})
