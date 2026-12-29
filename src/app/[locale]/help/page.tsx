// Ayuda y contacto: a quién escribir y qué hacer en los casos más frecuentes,
// también sin sesión. Enlazada desde todos los pies (`lib/legal/footer-links`).
import type { Metadata } from 'next'
import { getTranslations, setRequestLocale } from 'next-intl/server'
import { routing } from '@/i18n/routing'
import { Header } from '@/components/layout/Header'
import { Footer } from '@/components/layout/Footer'
import { richTags } from '@/components/legal/LegalDocument'
import { siteUrl } from '@/lib/site-url'

interface Props {
  params: Promise<{ locale: string }>
}

/** Apartados y sus párrafos, en orden (claves literales para los tests de i18n). */
const SECTIONS = [
  { id: 'access', title: 'sections.access.title', body: ['sections.access.p1', 'sections.access.p2'] },
  { id: 'bug', title: 'sections.bug.title', body: ['sections.bug.p1'] },
  { id: 'report', title: 'sections.report.title', body: ['sections.report.p1'] },
  { id: 'data', title: 'sections.data.title', body: ['sections.data.p1'] },
] as const

// D-02: HTML estático por idioma, servido desde el CDN.
export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }))
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params
  setRequestLocale(locale)
  const t = await getTranslations('help')
  const base = siteUrl()
  return {
    title: t('title'),
    description: t('metaDescription'),
    alternates: {
      canonical: `${base}/${locale}/help`,
      languages: { es: `${base}/es/help`, en: `${base}/en/help`, 'x-default': `${base}/es/help` },
    },
  }
}

export default async function HelpPage({ params }: Props) {
  const { locale } = await params
  setRequestLocale(locale)
  const t = await getTranslations('help')
  const tags = richTags(locale)

  return (
    <div className="min-h-screen flex flex-col">
      <Header locale={locale} />
      <main id="main" className="page-grid flex-1 py-10 md:py-16">
        <div className="max-w-[68ch]">
          <h1 className="font-display font-extrabold text-4xl md:text-5xl tracking-tight text-text-primary mb-6">
            {t('title')}
          </h1>
          <p className="text-text-secondary leading-relaxed mb-10 [overflow-wrap:anywhere]">{t.rich('intro', tags)}</p>
          <div className="flex flex-col gap-10">
            {SECTIONS.map((section) => (
              <section key={section.id} aria-labelledby={section.id}>
                <h2
                  id={section.id}
                  className="font-display font-extrabold text-2xl tracking-tight text-text-primary mb-3 scroll-mt-24"
                >
                  {t(section.title)}
                </h2>
                <div className="flex flex-col gap-3 text-text-secondary leading-relaxed">
                  {section.body.map((key) => (
                    <p key={key}>{t.rich(key, tags)}</p>
                  ))}
                </div>
              </section>
            ))}
          </div>
        </div>
      </main>
      <Footer />
    </div>
  )
}
