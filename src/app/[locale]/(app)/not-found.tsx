import { getLocale, getTranslations } from 'next-intl/server'
import { SalaNotFoundLazy } from '@/components/layout/sala/SalaNotFoundLazy'
import { NotFoundContent } from '@/components/ui/NotFoundContent'
import { salaMarcaEnabled } from '@/lib/flags/sala'

/**
 * 404 de la zona con sesión: una lista, un grupo o un chat que no es tuyo, un
 * perfil que no existe. Va dentro del armazón de la app, con su cabecera y su
 * menú (la de `[locale]/not-found.tsx` ocupa la pantalla entera y deja sin
 * navegación). Aquí sí se puede leer la cookie de prueba: todas estas páginas
 * son dinámicas, y las públicas no pasan por este archivo.
 */
export default async function AppNotFound() {
  const [t, locale, sala] = await Promise.all([getTranslations('errors'), getLocale(), salaMarcaEnabled()])
  const texts = { title: t('notFoundTitle'), description: t('notFoundDescription'), goHome: t('goHome') }
  if (sala) return <SalaNotFoundLazy {...texts} search={t('notFoundSearch')} />
  return (
    <NotFoundContent
      {...texts}
      homeHref={`/${locale}/home`}
      more={{ href: `/${locale}/search`, label: t('notFoundSearch') }}
      inApp
    />
  )
}
