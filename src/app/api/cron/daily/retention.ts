// ============================================================
// KULTURA — Cron diario: plazos de conservación del correo y de los avisos
// (fase 8.5 Av0f; A6, Q6–Q8 de Víctor)
//
// - `email_sends` (una fila por persona y semana, con `returned_at`): se
//   borran las semanas de hace más de 13 (≈ 90 días). `period` es la semana
//   ISO como texto («2026-W51»): se compara como texto (mismo formato, con
//   ceros). Con `kind = 'weekly'` (el único que admite la tabla) lo cubre
//   `email_sends_period_idx (kind, period, status)`. La fila entera (Q7).
// - `email_optin_requests` (registro de enlaces de confirmación enviados, para
//   los topes): más de 2 días. Los topes miran como mucho un día atrás.
// - `notifications`: las leídas de hace más de 90 días y todas las de hace
//   más de 12 meses (Q6; la bandeja enseña 50).
// - `email_consent_events` NO se toca: altas y bajas se guardan mientras
//   exista la cuenta, como prueba del consentimiento (Q8 a).
//
// Con el service role, que tiene DELETE en las tres. Cada borrado va por su
// lado: si uno falla, los demás se hacen igual y el cron sale en rojo. Tolera
// que una tabla aún no exista (la del correo puede no estar en una base).
// En los registros solo van códigos y recuentos, nunca filas.
// ============================================================

import type { SupabaseClient } from '@supabase/supabase-js'
import { createLogger } from '@/lib/logger'
import { isNotMigrated } from '@/lib/supabase/not-migrated'
import { addDays, dateInZone, isoWeek } from '@/lib/calendar/types'

const log = createLogger('cron/retention')

/** Semanas de `email_sends` que se conservan (13 ≈ 90 días). */
export const EMAIL_SENDS_KEEP_WEEKS = 13
/** Días que se conserva el registro de enlaces de confirmación enviados. */
export const OPTIN_REQUESTS_KEEP_DAYS = 2
/** Días que se conserva un aviso ya leído. */
export const READ_NOTIFICATIONS_KEEP_DAYS = 90
/** Días que se conserva cualquier aviso (12 meses). */
export const NOTIFICATIONS_KEEP_DAYS = 365

const DAY_MS = 24 * 3600 * 1000

type Step = { status: 'done'; deleted: number } | { status: 'skipped' } | { status: 'error' }

export interface RetentionResult {
  status: 'done' | 'error'
  emailSends: Step
  optinRequests: Step
  readNotifications: Step
  oldNotifications: Step
}

type DeleteResult = { count: number | null; error: { code?: string | null; message?: string } | null }

async function step(name: string, run: () => PromiseLike<DeleteResult>): Promise<Step> {
  try {
    const { count, error } = await run()
    if (error) {
      if (isNotMigrated(error)) return { status: 'skipped' }
      log.error(`retención ${name}: ${error.code ?? 'error'}`)
      return { status: 'error' }
    }
    return { status: 'done', deleted: count ?? 0 }
  } catch (e) {
    log.error(`retención ${name}: ${e instanceof Error ? e.message : String(e)}`)
    return { status: 'error' }
  }
}

/** La primera semana que se conserva: la de hoy menos 13 semanas. */
export function emailSendsCutoffWeek(now: Date): string {
  return isoWeek(addDays(dateInZone(now), -7 * EMAIL_SENDS_KEEP_WEEKS))
}

export async function purgeRetention(admin: Pick<SupabaseClient, 'from'>, now: Date = new Date()): Promise<RetentionResult> {
  const before = (days: number) => new Date(now.getTime() - days * DAY_MS).toISOString()

  const emailSends = await step('email_sends', () =>
    admin.from('email_sends').delete({ count: 'exact' }).eq('kind', 'weekly').lt('period', emailSendsCutoffWeek(now))
  )
  const optinRequests = await step('email_optin_requests', () =>
    admin.from('email_optin_requests').delete({ count: 'exact' }).lt('created_at', before(OPTIN_REQUESTS_KEEP_DAYS))
  )
  const readNotifications = await step('notifications leídas', () =>
    admin.from('notifications').delete({ count: 'exact' }).lt('read_at', before(READ_NOTIFICATIONS_KEEP_DAYS))
  )
  const oldNotifications = await step('notifications', () =>
    admin.from('notifications').delete({ count: 'exact' }).lt('created_at', before(NOTIFICATIONS_KEEP_DAYS))
  )

  const steps = [emailSends, optinRequests, readNotifications, oldNotifications]
  return {
    status: steps.some((s) => s.status === 'error') ? 'error' : 'done',
    emailSends,
    optinRequests,
    readNotifications,
    oldNotifications,
  }
}
