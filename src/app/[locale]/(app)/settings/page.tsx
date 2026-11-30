import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import { isDemoUser } from '@/lib/demo'
import { getTranslations } from 'next-intl/server'
import { SettingsForm } from './SettingsForm'
import { PlatformsSection } from './PlatformsSection'
import { readPlatforms } from '@/lib/platforms/platforms'
import { isLibraryVisibility } from '@/lib/account/identity'
import { readAccountState } from '@/lib/account/account-state'
import { ACCOUNT_GRACE_DAYS } from '@/lib/account/identity'
import { hasPasswordIdentity } from '@/lib/account/reauth'
import { readRatingScale } from '@/lib/library/scale'
import { weeklyEmailAllowedFor, weeklyEmailConfig } from '@/lib/email/config'
import { readWeeklyEmailPreference } from '@/lib/email/preferences'
import { OPTIN_TOKEN_TTL_SECONDS } from '@/lib/email/unsubscribe-token'
import { salaAjustesEnabled } from '@/lib/flags/sala'
import { SalaSettingsLazy } from '@/components/settings/sala/SalaSettingsLazy'

function isOptinPending(requestedAt: string | null): boolean {
  if (!requestedAt) return false
  return Date.now() - new Date(requestedAt).getTime() < OPTIN_TOKEN_TTL_SECONDS * 1000
}
import type { Metadata } from 'next'

/**
 * Columnas de `users` que pinta Ajustes (fase 8.5 A0). Antes `select('*')`:
 * traía lo que la página no usa; minimización, como el perfil (P1).
 */
const SETTINGS_COLUMNS = 'username, bio, avatar_color, avatar_icon, preferred_locale, library_visibility'

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('settings')
  return { title: t('title') }
}

interface SettingsPageProps {
  params: Promise<{ locale: string }>
  searchParams?: Promise<{ email?: string }>
}

export default async function SettingsPage({ params, searchParams }: SettingsPageProps) {
  const { locale } = await params
  const query = (await searchParams) ?? {}
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect(`/${locale}/login?next=${encodeURIComponent(`/${locale}/settings`)}`)

  // F-28: el correo semanal solo se ofrece con todo configurado (bandera,
  // claves y, si existe, WEEKLY_EMAIL_ONLY) y nunca a la demo.
  const offerWeeklyEmail = !isDemoUser(user) && weeklyEmailAllowedFor(weeklyEmailConfig(), user)
  const [{ data: profile }, account, platforms, weeklyEmail] = await Promise.all([
    supabase.from('users').select(SETTINGS_COLUMNS).eq('id', user.id).single(),
    readAccountState(supabase, user.id),
    // F-25: tabla privada (RLS: solo el dueño); `null` sin la migración.
    readPlatforms(supabase, user.id, locale),
    // F-28: `null` sin la migración (la opción no se enseña).
    offerWeeklyEmail ? readWeeklyEmailPreference(supabase, user.id) : Promise.resolve(null),
  ])

  // D-04b: el selector solo si la columna trae un valor válido.
  const visibility = (profile as { library_visibility?: unknown } | null)?.library_visibility
  const initialLibraryVisibility =
    isLibraryVisibility(visibility) ? visibility : null

  // F-25: «Mis plataformas» solo si su tabla existe (migración aplicada).
  const platformsSlot = platforms ? (
    <PlatformsSection
      initialServices={platforms.services}
      initialRegion={platforms.region}
      isDemo={isDemoUser(user)}
    />
  ) : null

  const props = {
    initialUsername: profile?.username ?? '',
    initialBio: profile?.bio ?? null,
    initialAvatarColor: profile?.avatar_color ?? 'blue',
    initialAvatarIcon: profile?.avatar_icon ?? null,
    initialLocale: profile?.preferred_locale ?? null,
    userEmail: user.email ?? '',
    isDemo: isDemoUser(user),
    // Vuelta del enlace de cambio de email (`/api/auth/callback`).
    emailConfirmed: query.email === 'confirmed',
    initialLibraryVisibility: isDemoUser(user) ? null : initialLibraryVisibility,
    deletionRequestedAt: account.state?.deletion_requested_at ?? null,
    // Mismo cálculo que GET /api/account: con la bandera y la tabla, 7 días.
    graceDays: account.migrated ? ACCOUNT_GRACE_DAYS : 0,
    hasPassword: hasPasswordIdentity(user),
    // F-24 → F-28: la escala de notas vive aquí (antes, en la Biblioteca).
    initialRatingScale: readRatingScale(user),
    initialWeeklyEmail: weeklyEmail
      ? {
          weekly: weeklyEmail.weekly,
          consentedAt: weeklyEmail.consentedAt,
          // Enlace de confirmación enviado y aún vigente (7 días).
          pending: isOptinPending(weeklyEmail.optinRequestedAt),
        }
      : null,
  }

  // Fase 8.5 A1: con `SALA_AJUSTES`, Ajustes en «Sala» (por `next/dynamic`:
  // con la bandera apagada no trae su código ni sus hojas). Mismos datos.
  // A2: «Sala» pinta sus plataformas con los datos (sin la pieza de hoy).
  if (await salaAjustesEnabled()) {
    return (
      <SalaSettingsLazy
        {...props}
        initialPlatforms={platforms ? { services: platforms.services, region: platforms.region } : null}
      />
    )
  }

  return (
    <main className="page-grid [&>*]:max-w-[640px] py-8">
      <SettingsForm {...props} platformsSlot={platformsSlot} />
    </main>
  )
}
