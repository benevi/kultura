// ============================================================
// KULTURA — Armazón de la entrada en «Sala» (fase 8.5 En1, bandera SALA_ENTRADA)
//
// Sin tarjeta, sobre el fondo de «Sala» y siempre en oscuro (Q16). En
// escritorio (≥ 1024 px), dos columnas: a la izquierda una imagen de la
// semana de la landing (bucket propio o su respaldo local, nunca un proveedor
// directo, Q6) con su pie «título · formato · año» debajo, sin texto encima
// de la imagen; a la derecha la columna del formulario, alineada arriba para
// que un error no la haga saltar. En el móvil, solo la columna: la imagen ni
// se descarga (`<picture>` con la fuente solo para ≥ 1024 px).
//
// Arriba, el logo D1 enlazado a la portada; abajo, el pie legal (LSSI art. 10)
// y la atribución de los catálogos, porque la imagen es de uno de ellos.
// Componente de servidor: los textos llegan ya traducidos. La imagen llega
// aparte (`image`), dentro de su `<Suspense>`: el formulario no espera a la
// consulta de las imágenes de la semana.
// ============================================================

import type { ReactNode } from 'react'
import { getTranslations } from 'next-intl/server'
import { SalaChromeAssets } from '@/components/layout/sala/SalaChromeAssets'
import { SALA_FOOTER_LINK, SalaFooterText } from '@/components/layout/sala/SalaFooterParts'
import { renderDataAttribution } from '@/components/legal/DataAttribution'
import { SalaLogo } from '@/components/sala/SalaLogo'
import { legalFooterLinks } from '@/lib/legal/footer-links'

/** Imagen de 1×1 transparente: lo que pinta el `<img>` en el móvil, sin pedir nada. */
const PIXEL = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7'

interface SalaAuthImageProps {
  /** URL de la imagen (bucket `landing` o `/landing/fallback/…`). */
  src: string
  /** Foco del encuadre, 0-1. */
  focus: [number, number]
  /** «Dexter: Resurrección · Serie · 2025», ya compuesto. */
  caption: string
}

/**
 * La imagen de la columna izquierda, solo en escritorio. Un `<aside>` con el
 * nombre de su pie (que no quede fuera de las regiones) y, en el DOM, después
 * del formulario: se lee al final aunque se vea a la izquierda. La imagen no
 * lleva `alt` (el pie ya dice qué es) y tiene prioridad: en escritorio es lo
 * más grande de la pantalla (LCP).
 */
export function SalaAuthImage({ src, focus, caption }: SalaAuthImageProps) {
  return (
    <aside
      aria-labelledby="sala-entrada-imagen"
      className="hidden lg:sticky lg:top-0 lg:col-start-1 lg:row-start-1 lg:flex lg:h-dvh lg:flex-col"
    >
      <figure className="flex min-h-0 flex-1 flex-col">
        <picture className="block min-h-0 flex-1">
          <source media="(min-width: 1024px)" srcSet={src} />
          <img
            src={PIXEL}
            alt=""
            fetchPriority="high"
            className="h-full w-full object-cover"
            style={{ objectPosition: `${Math.round(focus[0] * 100)}% ${Math.round(focus[1] * 100)}%` }}
          />
        </picture>
        <figcaption
          id="sala-entrada-imagen"
          className="bg-sala-panel px-sala-margin py-3 sala-type-small text-sala-ink-secondary [overflow-wrap:anywhere]"
        >
          {caption}
        </figcaption>
      </figure>
    </aside>
  )
}

interface SalaAuthShellProps {
  locale: string
  /** Nombre del enlace del logo («Volver a la portada de KULTURA»). */
  backLabel: string
  /** La imagen de escritorio (`SalaAuthImage`), normalmente dentro de su `<Suspense>`. */
  image?: ReactNode
  children: ReactNode
}

/**
 * El pie de la entrada en «Sala»: enlaces legales (LSSI art. 10) y la
 * atribución de los catálogos. Lo comparten el login, el reset y la bienvenida.
 */
export async function renderSalaAuthFooter(locale: string) {
  const tl = await getTranslations('legal')
  return (
    <footer data-sala-footer="" className="bg-sala-panel pb-6 pt-4 text-sala-ink-secondary">
      <nav aria-label={tl('nav.label')} className="px-sala-margin">
        <ul className="-mx-2 flex flex-wrap items-center">
          {legalFooterLinks(tl).map((l) => (
            <li key={l.key}>
              <a href={`/${locale}${l.href}`} className={SALA_FOOTER_LINK}>
                <SalaFooterText>{l.text}</SalaFooterText>
              </a>
            </li>
          ))}
        </ul>
      </nav>
      {await renderDataAttribution('px-sala-margin pt-2 sala-type-small', { sala: true })}
    </footer>
  )
}

export async function SalaAuthShell({ locale, backLabel, image, children }: SalaAuthShellProps) {
  return (
    <div
      data-theme="dark"
      data-sala-entrada=""
      className="min-h-dvh bg-sala-background font-sala-text text-sala-ink lg:grid lg:grid-cols-2"
    >
      <SalaChromeAssets />
      <div className="flex min-h-dvh min-w-0 flex-col lg:col-start-2 lg:row-start-1">
        <header className="px-sala-margin pt-4">
          <a
            href={`/${locale}`}
            aria-label={backLabel}
            className="inline-flex min-h-sala-target items-center text-sala-ink sala-focused:sala-focus"
          >
            <SalaLogo height={28} className="h-7 w-auto" />
          </a>
        </header>
        <main id="main" className="w-full max-w-md flex-1 self-center px-sala-margin pb-12 pt-6 lg:self-start">
          {children}
        </main>
        {await renderSalaAuthFooter(locale)}
      </div>
      {image}
    </div>
  )
}
