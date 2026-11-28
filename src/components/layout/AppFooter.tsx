import { getTranslations } from 'next-intl/server'
import { Link } from '@/i18n/navigation'
import { renderDataAttribution } from '@/components/legal/DataAttribution'
import { legalFooterLinks } from '@/lib/legal/footer-links'
import { SALA_FOOTER, SALA_FOOTER_LINK, SalaFooterLogo, SalaFooterText } from '@/components/layout/sala/SalaFooterParts'

const FOOTER_LINK =
  'inline-flex items-center min-h-11 px-2 rounded-2xl text-sm text-text-secondary hover:text-accent-pink transition-colors ' +
  'focus-visible:[outline-style:solid] focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-focus-ring'

/**
 * Pie de la app con sesión. En móvil queda por encima de la `BottomNav`
 * porque el layout pone el relleno inferior en el envoltorio que lo incluye
 * (MOV-6, ROJO-11: la atribución a TMDB y RAWG se ve entera). Los enlaces
 * legales van en el mismo orden que el pie público (WCAG 3.2.6).
 *
 * Con `sala` (fase 8.5 M3, bandera `SALA_MARCA`), el de «Sala»: mismos enlaces
 * y atribución, con el logo D1 y las piezas de `SalaFooterParts`. Las hojas de
 * «Sala» ya las trae la cabecera, que va en el mismo armazón.
 */
export async function AppFooter({ sala = false }: { sala?: boolean } = {}) {
  const t = await getTranslations('nav')
  const tLegal = await getTranslations('legal')
  const links = [
    ...legalFooterLinks(tLegal).map((l) => ({ key: l.key as string, href: l.href, text: l.text })),
    { key: 'suggestions', href: '/suggestions', text: t('suggestions') },
  ]

  if (sala) {
    return (
      <footer data-sala-footer="" className={SALA_FOOTER}>
        <div className="page-grid pt-6 flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
          <SalaFooterLogo />
          <nav aria-label={t('footerNav')}>
            <ul className="flex flex-wrap items-center -mx-2">
              {links.map((l) => (
                <li key={l.key}>
                  <Link href={l.href} className={SALA_FOOTER_LINK}>
                    <SalaFooterText>{l.text}</SalaFooterText>
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        </div>
        {await renderDataAttribution('page-grid pt-2 pb-8', { sala: true })}
      </footer>
    )
  }

  return (
    <footer className="border-t border-surface-border mt-8">
      <div className="page-grid pt-2 flex flex-wrap items-center justify-between gap-x-4">
        <span className="font-display text-sm font-bold tracking-widest text-text-tertiary" translate="no">
          KULTURA
        </span>
        <nav aria-label={t('footerNav')}>
          <ul className="flex flex-wrap items-center -mx-2">
            {legalFooterLinks(tLegal).map((l) => (
              <li key={l.key}>
                <Link href={l.href} className={FOOTER_LINK}>
                  {l.text}
                </Link>
              </li>
            ))}
            <li>
              <Link href="/suggestions" className={FOOTER_LINK}>
                {t('suggestions')}
              </Link>
            </li>
          </ul>
        </nav>
      </div>
      {await renderDataAttribution('page-grid pt-1 pb-6')}
    </footer>
  )
}
