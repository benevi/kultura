// ============================================================
// KULTURA — /[locale]/welcome (onboarding, CRE-6)
//
// Tras el alta: puntuar títulos conocidos → primeras recomendaciones con el
// botón de "Para ti" → nombre público y personaje (Q12) (fase 8.2 y En0f).
// Si falta la casilla de edad y términos (alta con Google), el orden de
// antes: nombre con la casilla → formatos → puntuar → recomendaciones. Al
// puntuar, opcional, importar el historial de otra app (F-26). Objetivo: primer
// valor en menos de un minuto. Todo se puede saltar.
//
// Fuera de `(app)`: sin la navegación de la app, a pantalla completa. Pide
// sesión (sin ella → login con vuelta aquí) y nunca la demo, que no escribe.
// ============================================================

import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { NextIntlClientProvider, type AbstractIntlMessages } from 'next-intl'
import { getMessages, getTranslations } from 'next-intl/server'
import { createClient } from '@/lib/supabase/server'
import { isDemoUser } from '@/lib/demo'
import { resolveAuthNext } from '@/lib/utils/safe-redirect'
import { GENERATED_USERNAME_REGEX } from '@/lib/account/identity'
import { hasAcceptedTerms, readAccountState } from '@/lib/account/account-state'
import { AUTH_PAGE, renderAuthFooter } from '@/components/legal/AuthFooter'
import { SalaWelcomeShell } from '@/components/welcome/sala/SalaWelcomeShell'
import { SalaWelcomeFlow } from '@/components/welcome/sala/SalaWelcomeFlow'
import { salaEntradaEnabled } from '@/lib/flags/sala'
import { WelcomeFlow } from './WelcomeFlow'

interface WelcomeProps {
  params: Promise<{ locale: string }>
  searchParams?: Promise<{ next?: string }>
}

export async function generateMetadata({ params }: WelcomeProps): Promise<Metadata> {
  const { locale } = await params
  const t = await getTranslations({ locale, namespace: 'onboarding' })
  return { title: t('metaTitle'), robots: { index: false, follow: false } }
}

/**
 * Namespaces que usa el cliente de esta página. Se pasan en su propio
 * proveedor para no depender de qué recorte del layout (REN-5) llegue aquí.
 */
const CLIENT_NAMESPACES = ['onboarding', 'auth', 'aiRecommendations', 'discoverFilters', 'media', 'errors', 'common'] as const

export default async function WelcomePage({ params, searchParams }: WelcomeProps) {
  const { locale } = await params
  const next = resolveAuthNext((await searchParams)?.next ?? null, locale)
  // `next` nunca vuelve aquí: se cortaría el bucle al terminar.
  const finish = next.startsWith(`/${locale}/welcome`) ? `/${locale}/home` : next

  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) {
    redirect(`/${locale}/login?next=${encodeURIComponent(`/${locale}/welcome?next=${encodeURIComponent(finish)}`)}`)
  }
  if (isDemoUser(user)) redirect(`/${locale}/home`)

  const [{ data: profile }, account] = await Promise.all([
    supabase.from('users').select('username, avatar_icon').eq('id', user.id).maybeSingle(),
    readAccountState(supabase, user.id),
  ])
  const onboarded = Boolean(account.state?.onboarded_at || user.app_metadata?.onboarded_at)
  const termsAccepted = hasAcceptedTerms(account.state)
  if (onboarded && termsAccepted) redirect(finish)

  const currentUsername = (profile as { username?: string } | null)?.username ?? ''
  const currentAvatarIcon = (profile as { avatar_icon?: string | null } | null)?.avatar_icon ?? null
  const all = await getMessages()
  const messages = Object.fromEntries(
    CLIENT_NAMESPACES.filter((ns) => ns in all).map((ns) => [ns, all[ns]])
  )

  // En3 (fase 8.5): en «Sala» detrás de SALA_ENTRADA. Apagada, la página de
  // hoy sin un cambio.
  // La vista se elige aquí: con la bandera apagada no viaja el JS de «Sala».
  const sala = await salaEntradaEnabled()
  const Flow = sala ? SalaWelcomeFlow : WelcomeFlow
  const flow = (
    <NextIntlClientProvider locale={locale} messages={messages}>
      <Flow
        locale={locale === 'en' ? 'en' : 'es'}
        next={finish}
        currentUsername={currentUsername}
        currentAvatarIcon={currentAvatarIcon}
        // Un nombre generado (`u_xxxxxx`) se ofrece cambiar con el campo vacío;
        // uno ya elegido se deja escrito.
        suggestChange={GENERATED_USERNAME_REGEX.test(currentUsername)}
        needsTerms={!termsAccepted}
        // En0a: cuenta que ya hizo el onboarding pero no tiene la aceptación
        // guardada (anterior a la casilla, o alta con Google que se la saltó):
        // solo se le pide la casilla.
        termsOnly={onboarded && !termsAccepted}
        // F-26: textos del paso opcional "Importar", solo en esta página (el
        // paso los envuelve en su propio <ImportMessages>).
        userId={user.id}
        importMessages={((all as Record<string, unknown>).import as AbstractIntlMessages | undefined) ?? null}
      />
    </NextIntlClientProvider>
  )

  if (sala) return <SalaWelcomeShell locale={locale}>{flow}</SalaWelcomeShell>

  return (
    <div className={AUTH_PAGE}>
      {flow}
      {/* A24: pie legal y atribución de los catálogos (la bienvenida enseña
          portadas y datos de TMDB, RAWG…). */}
      {await renderAuthFooter({ locale, attribution: true })}
    </div>
  )
}
