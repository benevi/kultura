// ============================================================
// KULTURA — Unirse a un canal de Supabase Realtime con la sesión (fase 8.5 C6, C12)
//
// El JWT tiene que estar aplicado al socket ANTES del `phx_join`: el join usa
// el token CACHEADO (`socket.accessTokenValue`); un canal que se une como
// `anon` queda SUBSCRIBED pero WALRUS descarta todos los eventos de
// `postgres_changes`, y un `access_token` enviado después NO re-autoriza la
// suscripción ya creada. Además supabase-js solo propaga el token en
// SIGNED_IN/TOKEN_REFRESHED (nunca en INITIAL_SESSION, la sesión restaurada de
// las cookies). Por tanto:
//   1. no se une hasta TENER token,
//   2. `await setAuth(token)` antes de `subscribe`,
//   3. `onAuthStateChange` (INITIAL_SESSION incluido) como fuente del token y
//      de su refresco, más `getSession()` por si ese evento ya pasó.
//
// Lo hacía solo el globo de no leídos (`UnreadChatProvider`); el canal de la
// conversación se unía sin esperar y, como los efectos de los hijos corren
// antes que los del proveedor, al abrir `/chat/<id>` directamente (desde un
// aviso) podía no recibir nada en tiempo real (C12). Ahora lo usan los dos.
// ============================================================

import type { RealtimeChannel, SupabaseClient } from '@supabase/supabase-js'

/** Estado del canal tal como lo da `subscribe` (SUBSCRIBED, CHANNEL_ERROR, TIMED_OUT, CLOSED). */
export type ChannelStatus = 'SUBSCRIBED' | 'CHANNEL_ERROR' | 'TIMED_OUT' | 'CLOSED'

/**
 * Crea el canal con `build` (con sus `.on(...)`, sin suscribir) cuando hay
 * sesión, con el token ya aplicado, y lo suscribe. Devuelve la limpieza.
 */
export function joinWithAuth(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- cualquier esquema
  supabase: SupabaseClient<any, any, any>,
  build: () => RealtimeChannel,
  onStatus?: (status: ChannelStatus) => void
): () => void {
  let channel: RealtimeChannel | null = null
  let disposed = false
  let subscribing = false

  const withToken = async (token: string) => {
    if (disposed) return
    if (channel || subscribing) {
      // Canal ya creado (o creándose): solo mantener el token del socket al día.
      if (channel) await supabase.realtime.setAuth(token)
      return
    }
    subscribing = true
    await supabase.realtime.setAuth(token)
    if (disposed) {
      subscribing = false
      return
    }
    channel = build().subscribe((status) => {
      if (!disposed) onStatus?.(status as ChannelStatus)
    })
    subscribing = false
  }

  // Fuente 1: eventos de auth (INITIAL_SESSION incluido). Registrado antes de
  // cualquier subscribe para no perder el primer evento con sesión.
  const {
    data: { subscription },
  } = supabase.auth.onAuthStateChange((_event, session) => {
    if (session) void withToken(session.access_token)
  })

  // Fuente 2: la sesión ya disponible al montar (por si INITIAL_SESSION
  // disparó antes de registrar el listener).
  void supabase.auth.getSession().then(({ data: { session } }) => {
    if (session) void withToken(session.access_token)
  })

  return () => {
    disposed = true
    subscription.unsubscribe()
    if (channel) void supabase.removeChannel(channel)
  }
}
