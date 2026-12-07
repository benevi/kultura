// ============================================================
// KULTURA — Alta completada (D-12, CRE-1 + CRE-7). SOLO SERVIDOR.
//
// Lo llama el callback de auth la primera vez que entra una cuenta nueva
// (Google, enlace de confirmación o alta inmediata por correo): registra
// `signup_completed` con de dónde viene y, si llegó con una invitación
// firmada, crea la amistad con quien invitó.
//
// Q11: el origen del alta vive SOLO en el evento (que caduca a los 13 meses),
// no ligado a la cuenta. El alta por correo lo deja de paso en
// `user_metadata.attribution` (puede confirmarse en otro navegador); en cuanto
// el evento queda guardado, se borra de ahí.
// ============================================================

import type { SupabaseClient, User } from '@supabase/supabase-js'
import { isDemoUser } from '@/lib/demo'
import {
  storedAttribution,
  toStoredAttribution,
  type Attribution,
  type AttributionParams,
} from './attribution'
import { track } from './track'
import { acceptInvite, type InviteOutcome } from './invite'

export interface SignupResult {
  attribution: Attribution
  invite: InviteOutcome | null
  tracked: boolean
}

/** Lo que pesa más: la URL (el clic real) o lo que guardó el `signUp`. */
export function resolveSignupAttribution(fromUrl: AttributionParams, metadata: unknown): Attribution {
  // Una URL con cuña (F1) también cuenta como clic real aunque el canal sea
  // `direct`: Google no pasa por `signUp` y, si no, la cuña se perdería.
  if (fromUrl.channel !== 'direct' || fromUrl.wedge) return toStoredAttribution(fromUrl)
  return storedAttribution(metadata) ?? { channel: 'direct' }
}

type SignupUser = Pick<User, 'id' | 'app_metadata' | 'user_metadata'>

export async function recordSignup(
  supabase: SupabaseClient,
  user: SignupUser,
  fromUrl: AttributionParams,
): Promise<SignupResult | null> {
  if (isDemoUser(user)) return null
  const attribution = resolveSignupAttribution(fromUrl, user.user_metadata?.attribution)

  const provider = typeof user.app_metadata?.provider === 'string' ? user.app_metadata.provider : 'email'
  const ref = attribution.ref
  const inv = fromUrl.ref && fromUrl.ref === ref ? fromUrl.inv : undefined

  const [tracked, invite] = await Promise.all([
    track(
      user,
      'signup_completed',
      { ...attribution, provider },
      { dedupeKey: `signup_completed:${user.id}` },
    ),
    ref && inv ? acceptInvite(user, ref, inv) : Promise.resolve(null),
  ])
  // Q11: con el evento guardado, fuera de los metadatos. Si el evento falla,
  // se queda (el callback lo reintenta mientras la cuenta es nueva).
  if (tracked && user.user_metadata?.attribution) {
    await supabase.auth.updateUser({ data: { attribution: null } }).catch(() => undefined)
  }
  return { attribution, invite, tracked }
}
