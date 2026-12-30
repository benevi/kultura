// ============================================================
// KULTURA — Piezas de /best en «Sala» (fase 8.5, bandera `SALA_MARCA`)
// Migas, selectores de formato y de año, alta y portadas. Todo de servidor y
// con `<a>` (REN-9): estas páginas son estáticas y no suman JavaScript, así
// que no usan `SalaWorkCard` ni `SalaPoster` (llevan el `Link` de next-intl y
// una imagen de cliente), sino sus mismas clases y tokens.
// Las hojas de «Sala» llegan con la cabecera pública (`SalaPublicHeader`).
// ============================================================

import { getTranslations } from "next-intl/server";
import { BestPoster } from "@/components/best/BestPoster";
import { CONTENIDO, TEXTO, salaButtonClasses, type SalaButtonVariant } from "@/components/sala/sala-button-classes";
import { CLASES as SALA_LINK, TEXTO_SUELTO } from "@/components/sala/sala-link-classes";
import { BEST_FORMATS, type BestFormat } from "@/lib/best/best-of";
import { localeHref, loginHref, signUpHref } from "@/lib/best/links";
import type { Crumb } from "@/lib/best/seo";
import { cn } from "@/lib/utils/index";

/** Columna de las páginas de ranking, sobre el fondo de «Sala». */
export const SALA_BEST_MAIN =
  "page-grid [&>*]:max-w-6xl flex-1 py-6 md:py-8 flex flex-col font-sala-text text-sala-ink sala-type-text";

export const H1 = "max-w-[24ch] text-balance sala-type-heading [overflow-wrap:anywhere]";
export const H2 = "sala-type-heading [overflow-wrap:anywhere]";

/** Título que además es enlace: se marca en tinta, como las tarjetas de obra. */
export const HEADING_LINK = cn(
  "text-sala-ink no-underline sala-focused:sala-focus",
  "sala-hover:underline sala-hover:decoration-2 sala-hover:underline-offset-4",
);

export function SalaTextLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <a href={href} className={SALA_LINK.standalone}>
      <span className={TEXTO_SUELTO}>{children}</span>
    </a>
  );
}

export function SalaButtonLink({
  href,
  variant,
  rel,
  className,
  children,
}: {
  href: string;
  variant: SalaButtonVariant;
  rel?: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <a href={href} rel={rel} className={salaButtonClasses(variant, className)}>
      <span className={CONTENIDO}>
        <span className={TEXTO}>{children}</span>
      </span>
    </a>
  );
}

export async function SalaBestBreadcrumbs({ locale, crumbs }: { locale: string; crumbs: Crumb[] }) {
  const t = await getTranslations({ locale, namespace: "best" });
  const link = "inline-flex min-h-sala-target items-center sala-type-small sala-focused:sala-focus";
  return (
    <nav aria-label={t("breadcrumb.label")}>
      <ol className="flex flex-wrap items-center gap-x-2">
        {crumbs.map((c, i) => {
          const last = i === crumbs.length - 1;
          return (
            <li key={c.path} className="flex items-center gap-x-2">
              <a
                href={localeHref(locale, c.path)}
                aria-current={last ? "page" : undefined}
                className={cn(
                  link,
                  last
                    ? "font-semibold text-sala-ink"
                    : "text-sala-ink-secondary underline underline-offset-4 sala-hover:text-sala-ink",
                )}
              >
                {c.name}
              </a>
              {last ? null : (
                <span aria-hidden="true" className="text-sala-ink-secondary">
                  /
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

/**
 * Opción de un selector: la actual va rellena de tinta (y con `aria-current`);
 * las demás, con borde. Con colores forzados el relleno no se ve: se subraya.
 */
const OPTION =
  "inline-flex min-h-sala-target items-center justify-center border-2 px-3 sm:px-4 sala-type-label sala-focused:sala-focus";
const OPTION_ON =
  "border-sala-ink bg-sala-ink text-sala-background forced-colors:underline forced-colors:decoration-4 forced-colors:underline-offset-4";
const OPTION_OFF = "border-sala-border text-sala-ink sala-hover:border-sala-ink sala-hover:bg-sala-panel";

export async function SalaBestFormatNav({
  locale,
  current,
  hrefFor,
}: {
  locale: string;
  current?: BestFormat;
  hrefFor: (format: BestFormat) => string;
}) {
  const t = await getTranslations({ locale, namespace: "best" });
  return (
    <nav aria-label={t("nav.format")}>
      {/* En móvil, 2 × 2: los cuatro no caben en una fila y uno se quedaba solo. */}
      <ul className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
        {BEST_FORMATS.map((f) => (
          <li key={f}>
            <a
              href={localeHref(locale, hrefFor(f))}
              aria-current={f === current ? "page" : undefined}
              className={cn(OPTION, "w-full", f === current ? OPTION_ON : OPTION_OFF)}
            >
              {t(`chip.${f}`)}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}

export async function SalaBestYearNav({
  locale,
  format,
  years,
  current,
  label,
}: {
  locale: string;
  format: BestFormat;
  years: number[];
  current?: number;
  label?: string;
}) {
  const t = await getTranslations({ locale, namespace: "best" });
  return (
    <nav aria-label={label ?? t("nav.year")}>
      <ul className="flex flex-wrap gap-2">
        {years.map((y) => (
          <li key={y}>
            <a
              href={localeHref(locale, `/best/${format}/${y}`)}
              aria-current={y === current ? "page" : undefined}
              className={cn(OPTION, "tabular-nums", y === current ? OPTION_ON : OPTION_OFF)}
            >
              {y}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}

export async function SalaBestCta({ locale, year, returnTo }: { locale: string; year: number; returnTo: string }) {
  const t = await getTranslations({ locale, namespace: "best" });
  return (
    <section aria-labelledby="best-cta-title" className="flex flex-col items-start gap-4 bg-sala-panel p-6 md:p-8">
      <h2 id="best-cta-title" className={H2}>
        {t("cta.title")}
      </h2>
      <p className="max-w-prose text-sala-ink-secondary">{t("cta.body", { year })}</p>
      <div className="flex flex-wrap gap-3">
        <SalaButtonLink variant="primary" href={signUpHref(locale, returnTo)} rel="nofollow">
          {t("cta.action")}
        </SalaButtonLink>
        <SalaButtonLink variant="secondary" href={loginHref(locale, returnTo)} rel="nofollow">
          {t("cta.login")}
        </SalaButtonLink>
      </div>
    </section>
  );
}

/**
 * La portada real en su proporción (biblia §2): 2:3, y 16:9 en videojuegos.
 * Detrás, el color de la franja, por si la imagen tarda o no llega. Es adorno
 * para el lector (el título va al lado); el `alt` queda para buscadores.
 */
export function SalaBestCover({
  src,
  title,
  wide,
  sizes,
  priority,
  className,
}: {
  src: string;
  title: string;
  wide: boolean;
  sizes: string;
  priority?: boolean;
  className?: string;
}) {
  return (
    <span
      aria-hidden="true"
      data-sala-best-cover=""
      className={cn(
        "relative block overflow-hidden bg-sala-band forced-colors:[outline:1px_solid_CanvasText]",
        wide ? "aspect-video" : "aspect-[2/3]",
        className,
      )}
    >
      <BestPoster src={src} alt={title} sizes={sizes} priority={priority} />
    </span>
  );
}

/** Aviso en su sitio (vacío, provisional, proveedor caído): panel con borde. */
export const NOTE = "max-w-prose border-2 border-sala-border bg-sala-panel p-4 text-sala-ink";
