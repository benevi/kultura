// ============================================================
// KULTURA — Estado de la cuenta (F-12, solo servidor)
//
// `account_state` (migración 20261101120001_identity_privacy.sql) guarda lo
// que solo debe ver el dueño: aceptación de términos, onboarding y borrado
// pendiente. Las cuentas de antes de la tabla pueden tener el onboarding en
// `app_metadata` (solo lo escribe el service role): se sigue leyendo, pero ya
// no se escribe ahí (migración aplicada; F0, §7.5). Los términos solo cuentan
// si están en `account_state` (En0a).
// ============================================================

import type { SupabaseClient, User } from '@supabase/supabase-js'
import { isDemoUser } from '@/lib/demo'
import { TERMS_REQUIRED_VERSION, TERMS_VERSION } from '@/lib/account/identity'

/** Solo para la UI vieja (`(app)/profile/[username]/page.tsx`); se va con ella. */
export { isNotMigrated } from '@/lib/supabase/not-migrated'

export interface AccountState {
  terms_accepted_at: string | null
  terms_version: string | null
  onboarded_at: string | null
  deletion_requested_at: string | null
}

/** Una cuenta creada hace menos de esto se considera recién llegada (sin tabla). */
const NEW_ACCOUNT_WINDOW_MS = 15 * 60 * 1000

/**
 * Fila de `account_state` del usuario; `state: null` si no hay fila o falla la
 * lectura. `migrated` siempre es `true` (la tabla existe): se conserva porque
 * lo leen la UI vieja y `/api/account`.
 */
export async function readAccountState(
  supabase: SupabaseClient,
  userId: string,
): Promise<{ migrated: true; state: AccountState | null }> {
  const { data, error } = await supabase
    .from('account_state')
    .select('terms_accepted_at, terms_version, onboarded_at, deletion_requested_at')
    .eq('user_id', userId)
    .maybeSingle()
  if (error) return { migrated: true, state: null }
  return { migrated: true, state: (data as AccountState | null) ?? null }
}

type MaybeUser = Pick<User, 'id' | 'created_at' | 'app_metadata' | 'user_metadata'>

/** ¿Tiene que pasar por `/welcome`? Nunca la demo; las cuentas antiguas, tampoco. */
export async function needsOnboarding(supabase: SupabaseClient, user: MaybeUser): Promise<boolean> {
  if (isDemoUser(user)) return false
  const { state } = await readAccountState(supabase, user.id)
  if (state) return state.onboarded_at === null
  if (user.app_metadata?.onboarded_at) return false
  const created = Date.parse(user.created_at ?? '')
  return Number.isFinite(created) && Date.now() - created < NEW_ACCOUNT_WINDOW_MS
}

/**
 * ¿Aceptó ya los términos? Solo cuenta `account_state.terms_accepted_at` (con
 * su versión), que escribe el servidor: en el alta por correo, el disparador
 * `handle_new_user`; en `/welcome`, `recordTermsAcceptance`. Los metadatos del
 * usuario no valen: `user_metadata` lo puede escribir él mismo con
 * `auth.updateUser` y no lleva fecha ni versión (En0a, fase 8.5).
 *
 * Además, la versión aceptada tiene que ser al menos `TERMS_REQUIRED_VERSION`
 * (En0h): así un cambio de los términos que lo exija vuelve a pedir la casilla.
 * Una aceptación sin versión es de la primera (2026-10).
 */
export function hasAcceptedTerms(
  state: Pick<AccountState, 'terms_accepted_at' | 'terms_version'> | null,
): boolean {
  if (!state?.terms_accepted_at) return false
  return acceptedVersion(state.terms_version) >= TERMS_REQUIRED_VERSION
}

/**
 * La versión aceptada sale de los metadatos del alta, que escribe el cliente:
 * solo vale una «AAAA-MM» que no pase de la vigente; cualquier otra cuenta
 * como la primera, para que nadie se salte una re-aceptación futura.
 */
function acceptedVersion(v: string | null | undefined): string {
  return v && /^\d{4}-\d{2}$/.test(v) && v <= TERMS_VERSION ? v : FIRST_TERMS_VERSION
}

/** Primera versión de los términos con casilla (las versiones son «AAAA-MM»). */
const FIRST_TERMS_VERSION = '2026-10'

/**
 * Puerta de términos de la zona con sesión (En0a): `missing` si la lectura ha
 * ido bien y no hay aceptación; `unknown` si la lectura falla (entrar nunca
 * depende de un fallo de la base: se vuelve a mirar en la siguiente página).
 * La demo no acepta nada (la comparte todo el mundo y no escribe).
 */
export type TermsGate = 'accepted' | 'missing' | 'unknown'

export async function readTermsGate(supabase: SupabaseClient, user: MaybeUser): Promise<TermsGate> {
  if (isDemoUser(user)) return 'accepted'
  try {
    const { data, error } = await supabase
      .from('account_state')
      .select('terms_accepted_at, terms_version')
      .eq('user_id', user.id)
      .maybeSingle()
    if (error) return 'unknown'
    return hasAcceptedTerms(data as Pick<AccountState, 'terms_accepted_at' | 'terms_version'> | null)
      ? 'accepted'
      : 'missing'
  } catch {
    return 'unknown'
  }
}

/** Escribe en `account_state` con el cliente admin. Devuelve false si falla. */
async function writeAccountState(
  admin: SupabaseClient,
  user: MaybeUser,
  fields: Partial<AccountState>,
): Promise<boolean> {
  const { error } = await admin
    .from('account_state')
    .upsert({ user_id: user.id, ...fields, updated_at: new Date().toISOString() }, { onConflict: 'user_id' })
  return !error
}

export function recordTermsAcceptance(admin: SupabaseClient, user: MaybeUser): Promise<boolean> {
  return writeAccountState(admin, user, {
    terms_accepted_at: new Date().toISOString(),
    terms_version: TERMS_VERSION,
  })
}

export function markOnboarded(admin: SupabaseClient, user: MaybeUser): Promise<boolean> {
  return writeAccountState(admin, user, { onboarded_at: new Date().toISOString() })
}

/** Programa el borrado (ROJO-7). Solo con la tabla: sin ella no hay cron que lo cumpla. */
export async function scheduleDeletion(admin: SupabaseClient, userId: string): Promise<string | null> {
  const requestedAt = new Date().toISOString()
  const { error } = await admin
    .from('account_state')
    .upsert({ user_id: userId, deletion_requested_at: requestedAt, updated_at: requestedAt }, { onConflict: 'user_id' })
  return error ? null : requestedAt
}

export async function cancelDeletion(admin: SupabaseClient, userId: string): Promise<boolean> {
  const { error } = await admin
    .from('account_state')
    .update({ deletion_requested_at: null, updated_at: new Date().toISOString() })
    .eq('user_id', userId)
  return !error
}

export interface DeletionPreview {
  groups: Array<{ name: string; successor: string | null }>
  lists: Array<{ name: string; successor: string | null }>
}

/** Grupos y listas que cambian de dueño (o se pierden) al borrar la cuenta. */
export async function readDeletionPreview(admin: SupabaseClient, userId: string): Promise<DeletionPreview | null> {
  const { data, error } = await admin.rpc('deletion_preview', { p_user: userId })
  if (error || !data) return null
  const raw = data as Partial<DeletionPreview>
  return { groups: raw.groups ?? [], lists: raw.lists ?? [] }
}

/**
 * Avisos que la cuenta dejó en bandejas ajenas (fase 8.5 Av0b): llevan su
 * nombre y, en las recomendaciones, su mensaje. La cascada de Auth solo borra
 * los avisos *de* la cuenta (`user_id`), no los que otros recibieron de ella.
 * Recomendaciones e invitaciones a lista o grupo guardan `fromUserId`; «se
 * unió con tu invitación» guarda `userId`.
 */
async function deleteAuthoredNotifications(admin: SupabaseClient, userId: string): Promise<string | null> {
  const sent = await admin
    .from('notifications')
    .delete()
    .in('type', ['recommendation', 'list_invite', 'group_invite'])
    .eq('payload->>fromUserId', userId)
  if (sent.error) return sent.error.message
  const joined = await admin
    .from('notifications')
    .delete()
    .eq('type', 'invite_accepted')
    .eq('payload->>userId', userId)
  return joined.error ? joined.error.message : null
}

/**
 * Eventos de uso de OTRAS personas que la nombran: quien se registró con su
 * invitación guarda `ref` (su nombre de entonces) e `inviter_id`. La cascada de
 * Auth solo borra los eventos propios; de los ajenos se quitan esos dos datos.
 */
async function forgetInviter(admin: SupabaseClient, userId: string): Promise<string | null> {
  const [me, before] = await Promise.all([
    admin.from('users').select('username').eq('id', userId),
    admin.from('username_history').select('old_username').eq('user_id', userId),
  ])
  if (me.error || before.error) return (me.error ?? before.error)!.message
  const names = [
    ...((me.data ?? []) as Array<{ username: string }>).map((r) => r.username),
    ...((before.data ?? []) as Array<{ old_username: string }>).map((r) => r.old_username),
  ]
  const [byId, byName] = await Promise.all([
    admin.from('analytics_events').select('id, props').eq('props->>inviter_id', userId),
    admin.from('analytics_events').select('id, props').in('props->>ref', names),
  ])
  if (byId.error || byName.error) return (byId.error ?? byName.error)!.message
  for (const row of [...(byId.data ?? []), ...(byName.data ?? [])] as Array<{ id: string; props: Record<string, unknown> }>) {
    const props = { ...row.props }
    delete props.ref
    delete props.inviter_id
    const { error } = await admin.from('analytics_events').update({ props }).eq('id', row.id)
    if (error) return error.message
  }
  return null
}

/**
 * Borra la cuenta: primero traspasa grupos y listas colaborativas, después
 * borra sus avisos en bandejas ajenas y su rastro en eventos ajenos y por último el usuario de Auth, que
 * arrastra el resto en cascada. Si un paso falla, no se borra (el cron lo
 * reintenta al día siguiente): mejor no borrar que destruir lo de otros o
 * dejar su nombre en avisos que ya nadie podría quitar.
 */
export async function deleteAccountNow(
  admin: SupabaseClient,
  userId: string,
): Promise<
  | { ok: true; transferred: { groups: number; lists: number } | null }
  | { ok: false; step: 'transfer' | 'notifications' | 'events' | 'delete'; message: string }
> {
  const { data, error } = await admin.rpc('transfer_owned_content', { p_user: userId })
  if (error) return { ok: false, step: 'transfer', message: error.message }
  const notificationsError = await deleteAuthoredNotifications(admin, userId)
  if (notificationsError) return { ok: false, step: 'notifications', message: notificationsError }
  const eventsError = await forgetInviter(admin, userId)
  if (eventsError) return { ok: false, step: 'events', message: eventsError }
  const { error: deleteError } = await admin.auth.admin.deleteUser(userId)
  if (deleteError) return { ok: false, step: 'delete', message: deleteError.message }
  return { ok: true, transferred: (data as { groups: number; lists: number } | null) ?? null }
}
