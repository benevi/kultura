import 'server-only'
import { createAdminClient } from '@/lib/supabase/admin'
import { createLogger } from '@/lib/logger'

const log = createLogger('account/own-private')

// ============================================================
// KULTURA — Columnas de `users` que solo lee su dueño (fase 8.5)
//
// Fecha de alta, idioma y visibilidad de la biblioteca no son de nadie más:
// otras sesiones (la demo incluida) no deben leerlas. Los permisos por columna
// no distinguen la fila propia de las ajenas, así que la propia se lee aquí,
// en el servidor, con el service role y SIEMPRE con el id de una sesión ya
// comprobada (`auth.getUser`). Para las ajenas, `can_read_library` decide.
// ============================================================

export interface OwnPrivateColumns {
  created_at: string | null
  preferred_locale: string | null
  library_visibility: string | null
}

/** Las tres columnas privadas de la fila de `userId`; `null` si no se pueden leer. */
export async function readOwnPrivateColumns(userId: string): Promise<OwnPrivateColumns | null> {
  const { data, error } = await createAdminClient()
    .from('users')
    .select('created_at, preferred_locale, library_visibility')
    .eq('id', userId)
    .maybeSingle()
  if (error) {
    // Solo el código: ni el id ni filas en los logs.
    log.warn('own private columns read failed', { code: error.code })
    return null
  }
  if (!data) return null
  return data as OwnPrivateColumns
}
