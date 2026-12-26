import { redirect } from 'next/navigation'
import { headers } from 'next/headers'
import { loginRedirectPath, termsRedirectPath } from '@/lib/utils/safe-redirect'
import { createClient } from '@/lib/supabase/server'
import { readTermsGate } from '@/lib/account/account-state'
import { getUnreadCount } from '@/lib/social/notifications'
import { AppChrome, getChromeSession } from '@/components/layout/AppChrome'
import { getTranslations } from 'next-intl/server'
import { PwaShell } from '@/components/pwa/PwaShell'
import { salaMarcaEnabled } from '@/lib/flags/sala'
import type { InstallLabels } from '@/components/pwa/InstallPrompt'

export default async function AppLayout({
  children,
  params,
}: {
  children: React.ReactNode
  params: Promise<{ locale: string }>
}) {
  const { locale } = await params
  const { user, profile } = await getChromeSession()

  // Un solo salto y ya con locale (SEO-13). La página de origen viaja como
  // `next` si el middleware la ha dejado en `x-pathname`; si no, sin `next`.
  // Solo la zona con sesión redirige: la ficha (`/media`, D-01) es pública y
  // usa el mismo envoltorio sin esta comprobación.
  if (!user) redirect(loginRedirectPath(locale, (await headers()).get('x-pathname')))
  if (!profile) redirect(`/${locale}/login`)

  const [terms, unreadCount, t, sala] = await Promise.all([
    readTermsGate(await createClient(), user),
    getUnreadCount(user.id),
    getTranslations({ locale, namespace: 'pwa.install' }),
    salaMarcaEnabled(),
  ])

  // En0a: sin la casilla de edad y términos aceptada (en `account_state`), la
  // app no se usa. Pasa con altas de Google que salieron de /welcome sin
  // marcarla y con cuentas de antes de la casilla: van a /welcome, que se la
  // pide (y vuelve aquí). Si la lectura falla, se deja pasar: se vuelve a
  // mirar en la siguiente carga completa (al navegar dentro de la app Next no
  // repite este layout). La demo no la necesita. Ojo: la página se pinta en
  // paralelo y puede haber hecho su lectura antes del salto; la API no mira
  // la casilla (queda para otro PR).
  if (terms === 'missing') redirect(termsRedirectPath(locale, (await headers()).get('x-pathname')))

  return (
    <AppChrome user={user} profile={profile} unreadCount={unreadCount} sala={sala}>
      {children}
      {/* F-23: service worker y aviso de instalación (MOV-2, MOV-3). */}
      <PwaShell installLabels={installLabels(t)} sala={sala} />
    </AppChrome>
  )
}

function installLabels(t: (key: keyof InstallLabels) => string): InstallLabels {
  const keys = ['title', 'body', 'action', 'later', 'iosTitle', 'iosStepShare', 'iosStepAdd', 'iosDone'] as const
  return Object.fromEntries(keys.map((key) => [key, t(key)])) as unknown as InstallLabels
}
