// ============================================================
// KULTURA — Página de estado sin sesión en «Sala» (404 pública, 404 raíz y sin
// conexión; fase 8.5, `SALA_MARCA=1`).
//
// Componente de servidor y sin piezas de cliente propias: las 404 van en el
// árbol de todas las páginas y no pueden sumar JS al común (tope de
// Lighthouse). Por eso no usa `SalaBlockState` (su título es de cliente) ni
// `SalaLink`/`SalaButton` (el `Link` de next-intl no puede entrar en rutas
// cacheables, F-22): `<a>` con las clases de «Sala». Las hojas llegan por
// `SalaChromeAssets`, como en la cabecera pública: solo si esto se pinta.
// ============================================================

import { SalaLogo } from "@/components/sala/SalaLogo";
import { CLASES, TEXTO_SUELTO } from "@/components/sala/sala-link-classes";
import { CONTENIDO, TEXTO, salaButtonClasses, type SalaButtonVariant } from "@/components/sala/sala-button-classes";
import { SalaChromeAssets } from "./SalaChromeAssets";

/** Lo de dentro de un botón o enlace con aspecto de botón. */
export function salaLabel(text: string) {
  return (
    <span className={CONTENIDO}>
      <span className={TEXTO}>{text}</span>
    </span>
  );
}

export function SalaButtonAnchor({ href, variant, children }: { href: string; variant: SalaButtonVariant; children: string }) {
  return (
    <a href={href} className={salaButtonClasses(variant)}>
      {salaLabel(children)}
    </a>
  );
}

interface SalaPublicStateProps {
  /** Adorno encima del título (el «404», el dibujo sin red). Oculto a los lectores. */
  media: React.ReactNode;
  title: string;
  description: React.ReactNode;
  actions: React.ReactNode;
  /** Debajo de las acciones (la mitad en inglés de la 404 raíz). */
  children?: React.ReactNode;
}

export function SalaPublicState({ media, title, description, actions, children }: SalaPublicStateProps) {
  return (
    <main
      id="main"
      tabIndex={-1}
      data-sala-publica=""
      data-sala-estado=""
      className="page-grid flex min-h-dvh flex-col justify-center py-12 font-sala-text text-sala-ink sala-type-text outline-none"
    >
      <SalaChromeAssets />
      <div className="flex w-full max-w-2xl flex-col items-start">
        <SalaLogo height={24} />
        <div aria-hidden="true" className="mt-12 text-sala-ink-secondary">
          {media}
        </div>
        <h1 className="mt-6 max-w-[30ch] text-balance sala-type-heading [overflow-wrap:anywhere]">{title}</h1>
        <div className="mt-4 max-w-prose space-y-3 text-sala-ink-secondary">{description}</div>
        <div className="mt-8 flex max-w-full flex-wrap items-center gap-3">{actions}</div>
        {children}
      </div>
    </main>
  );
}

/** La mitad en otro idioma de la 404 raíz, en su panel («Sala» no usa líneas, biblia §1). */
export function SalaOtherLanguage({ lang, title, description, href, goHome }: Record<"lang" | "title" | "description" | "href" | "goHome", string>) {
  return (
    <div lang={lang} className="mt-12 flex w-full flex-col items-start gap-2 bg-sala-panel p-6">
      <h2 className="sala-type-data">{title}</h2>
      <p className="max-w-prose text-sala-ink-secondary">{description}</p>
      <a href={href} className={CLASES.standalone}>
        <span className={TEXTO_SUELTO}>{goHome}</span>
      </a>
    </div>
  );
}

/** Clases del botón principal para `RetryButton`, que es de cliente y las recibe hechas. */
export const salaPrimaryClasses = () => salaButtonClasses("primary");

/** El «404» de las dos páginas no encontradas, en el rótulo. */
export function Sala404() {
  return <p className="text-7xl leading-none sm:text-8xl sala-type-title">404</p>;
}
