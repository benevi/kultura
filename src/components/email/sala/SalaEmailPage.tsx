// ============================================================
// KULTURA — Páginas del correo en «Sala» (fase 8.5 Av3, bandera SALA_AVISOS)
// `/email/confirm` y `/email/unsubscribe`, sin sesión: la bandera se lee de
// la cookie de prueba. Sin la tarjeta: sobre el fondo de «Sala», `h1` que
// dice el estado (la vuelta del formulario es una página nueva), el texto y,
// si hay que pulsar, un `SalaButton` dentro del `<form method="post">` (sin
// JS). Inválido, caducado y error llevan el dibujo de error de
// `SalaBlockState`. Las salidas (Ajustes, Calendario, inicio), `SalaLink`
// sueltos (sus clases). Ningún texto sale de aquí.
// ============================================================

import type { ReactNode } from 'react'
import { SalaChromeAssets } from '@/components/layout/sala/SalaChromeAssets'
import { SalaBlockState } from '@/components/sala/SalaBlockState'
import { SalaButton } from '@/components/sala/SalaButton'
import { Link } from '@/i18n/navigation'
import { CLASES, TEXTO_SUELTO } from '@/components/sala/sala-link-classes'

export interface SalaEmailPageProps {
  /** El estado, para las pruebas (`data-sala-email`). */
  view: string
  tone: 'neutral' | 'error'
  title: string
  body: ReactNode
  /** Si hay que pulsar: adónde va el POST, con qué ficha y qué dice el botón. */
  form?: { action: string; token: string; locale: string; submit: string }
  /** Salidas, en orden. `href` es una ruta de la app sin idioma (`/settings#email`). */
  links: { href: string; label: string }[]
}

export function SalaEmailPage({ view, tone, title, body, form, links }: SalaEmailPageProps) {
  const exits = links.length ? (
    <span className="flex flex-wrap items-center gap-x-6">
      {links.map((l) => (
        // Con las clases de `SalaLink` y no el componente (como `SalaAuthHeader`):
        // son páginas públicas cuyo JS no lleva el namespace `common` que usa su
        // marca de «otra pestaña», y aquí todo son rutas de la app.
        <Link key={l.href} href={l.href} className={CLASES.standalone}>
          <span className={TEXTO_SUELTO}>{l.label}</span>
        </Link>
      ))}
    </span>
  ) : null
  return (
    // El fondo de «Sala» a todo el ancho, entre la cabecera y el pie (no una caja).
    <div className="flex flex-1 flex-col bg-sala-background">
      <main
        id="main"
        data-sala-email={view}
        className="page-grid [&>*]:max-w-xl flex-1 py-6 md:py-12 font-sala-text text-sala-ink"
      >
        <SalaChromeAssets />
        <SalaBlockState
          tone={tone}
          headingLevel={1}
          title={title}
          description={<p>{body}</p>}
          action={
            form ? (
              <form method="post" action={form.action} className="contents">
                <input type="hidden" name="t" value={form.token} />
                <input type="hidden" name="l" value={form.locale} />
                <SalaButton type="submit">{form.submit}</SalaButton>
              </form>
            ) : undefined
          }
          secondary={exits}
        />
      </main>
    </div>
  )
}

/** El correo de contacto dentro de una frase, con el aspecto de `SalaLink` en línea. */
export function SalaEmailLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a href={href} className={CLASES.inline}>
      {children}
    </a>
  )
}
