import type { Metadata } from 'next'
import { headers } from 'next/headers'
import { useLocale, useTranslations } from 'next-intl'
import { getTranslations } from 'next-intl/server'
import { Sala404, SalaButtonAnchor, SalaPublicState } from '@/components/layout/sala/SalaPublicState'
import { NotFoundContent } from '@/components/ui/NotFoundContent'
import { isAppLocale, localeFromAcceptLanguage } from '@/i18n/detect'
import { SITE_NAME } from '@/i18n/metadata'
import { salaMarcaForAll } from '@/lib/flags/sala'

/**
 * ACC-7/TXT-5: `<title>` en el idioma de la URL (antes, siempre el de la
 * portada en español). Absoluto porque con un primer segmento que no es un
 * idioma (`/algo.php`) el layout no da plantilla; entonces manda el navegador.
 */
export async function generateMetadata({
  params,
}: {
  params?: Promise<{ locale?: string }> | { locale?: string }
}): Promise<Metadata> {
  const raw = (await params)?.locale
  const locale = isAppLocale(raw) ? raw : localeFromAcceptLanguage((await headers()).get('accept-language'))
  const t = await getTranslations({ locale, namespace: 'errors' })
  return { title: { absolute: `${t('notFoundTitle')} · ${SITE_NAME}` }, robots: { index: false } }
}

export default function NotFound() {
  const t = useTranslations('errors')
  const locale = useLocale()

  // Fase 8.5: con `SALA_MARCA=1` (sin leer cookies: va en páginas estáticas).
  if (salaMarcaForAll()) {
    return (
      <SalaPublicState
        media={<Sala404 />}
        title={t('notFoundTitle')}
        description={<p>{t('notFoundDescription')}</p>}
        actions={
          <>
            <SalaButtonAnchor href={`/${locale}`} variant="primary">
              {t('goHome')}
            </SalaButtonAnchor>
            <SalaButtonAnchor href={`/${locale}/best`} variant="secondary">
              {t('notFoundRankings')}
            </SalaButtonAnchor>
          </>
        }
      />
    )
  }

  return (
    <NotFoundContent
      title={t('notFoundTitle')}
      description={t('notFoundDescription')}
      goHome={t('goHome')}
      homeHref={`/${locale}`}
      more={{ href: `/${locale}/best`, label: t('notFoundRankings') }}
    />
  )
}
