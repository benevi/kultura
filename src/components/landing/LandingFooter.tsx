import type { ReactNode } from "react";
import { SALA_FOOTER_LINK, SalaFooterLogo, SalaFooterText } from "@/components/layout/sala/SalaFooterParts";
import { LandingWord } from "./LandingWord";

export interface LandingFooterCopy {
  /** Nombre de la `nav` del pie. */
  nav: string;
  links: { href: string; text: string }[];
  otherLocale: { href: string; text: string; lang: string };
  /** Pie de proveedores de datos (ya renderizado en el servidor). */
  attribution: ReactNode;
}

/**
 * Pie de la landing y de las cuñas (estilos en `landing.css`, `.kl-foot`).
 * Enlaces `<a>`: son páginas públicas sin el JS del `Link` (REN-9). La portada
 * añade la palabra gigante KULTURA (`bigWord`); las cuñas no.
 *
 * `sala` (En5a, `SALA_ENTRADA=1`): las piezas del pie de «Sala»
 * (`SalaFooterParts`): el logo D1 en gris, enlaces sueltos de 48 px y el tono
 * `panel` sin línea. La palabra gigante sigue (En5b la cambia por el logo).
 */
export function LandingFooter({ copy, base, bigWord = false, sala = false }: { copy: LandingFooterCopy; base: string; bigWord?: boolean; sala?: boolean }) {
  if (sala) {
    return (
      <footer className="kl-foot font-sala-text text-sala-ink-secondary" data-sala-footer="">
        <div className="kl-foot-sala-row flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
          <SalaFooterLogo />
          <nav aria-label={copy.nav}>
            <ul className="-mx-2 flex flex-wrap items-center">
              {copy.links.map((l) => (
                <li key={l.href}>
                  <a href={`${base}${l.href}`} className={SALA_FOOTER_LINK}>
                    <SalaFooterText>{l.text}</SalaFooterText>
                  </a>
                </li>
              ))}
              <li>
                <a href={copy.otherLocale.href} hrefLang={copy.otherLocale.lang} lang={copy.otherLocale.lang} className={SALA_FOOTER_LINK}>
                  <SalaFooterText>{copy.otherLocale.text}</SalaFooterText>
                </a>
              </li>
            </ul>
          </nav>
        </div>
        {bigWord && (
          // En5b: la misma palabra del logo que abre la portada.
          <div className="kl-fword" aria-hidden="true" data-reveal="">
            <LandingWord />
          </div>
        )}
        <div className="kl-legal">
          <p>© {new Date().getFullYear()} KULTURA</p>
          {copy.attribution}
        </div>
      </footer>
    );
  }
  return (
    <footer className="kl-foot">
      <nav aria-label={copy.nav}>
        <ul className="kl-flinks">
          {copy.links.map((l) => (
            <li key={l.href}>
              <a href={`${base}${l.href}`}>{l.text}</a>
            </li>
          ))}
          <li>
            <a href={copy.otherLocale.href} hrefLang={copy.otherLocale.lang} lang={copy.otherLocale.lang}>
              {copy.otherLocale.text}
            </a>
          </li>
        </ul>
      </nav>
      {bigWord && (
        <div className="kl-fword kl-display" aria-hidden="true" data-reveal="">
          KULTURA
        </div>
      )}
      <div className="kl-legal">
        <p>© {new Date().getFullYear()} KULTURA</p>
        {copy.attribution}
      </div>
    </footer>
  );
}
