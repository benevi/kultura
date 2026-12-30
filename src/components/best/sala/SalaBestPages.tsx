// ============================================================
// KULTURA — /best y sus subrutas en «Sala» (fase 8.5, bandera `SALA_MARCA`)
// Las dos portadas (la del año está en `SalaBestRanking`, la única que carga
// «Compartir»), con los mismos textos, enlaces, orden de encabezados y
// JSON-LD que las de hoy. Los datos los resuelve cada página; aquí no se pide
// nada. Cabecera y pie ya salen en «Sala» con la misma bandera.
// ============================================================

import { getTranslations } from "next-intl/server";
import { Header } from "@/components/layout/Header";
import { Footer } from "@/components/layout/Footer";
import {
  BEST_FIRST_YEAR,
  BEST_FORMATS,
  isIndexableRanking,
  type BestFormat,
  type BestRanking,
} from "@/lib/best/best-of";
import { localeHref } from "@/lib/best/links";
import type { Crumb } from "@/lib/best/seo";
import {
  H1,
  H2,
  HEADING_LINK,
  NOTE,
  SALA_BEST_MAIN,
  SalaBestBreadcrumbs,
  SalaBestCta,
  SalaBestFormatNav,
  SalaBestYearNav,
  SalaTextLink,
} from "./SalaBestParts";
import { SalaBestTopRow } from "./SalaBestList";


function SectionHead({ id, href, title, more }: { id: string; href: string; title: string; more: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1">
      <h2 id={id} className={H2}>
        <a href={href} className={HEADING_LINK}>
          {title}
        </a>
      </h2>
      {more}
    </div>
  );
}

export async function SalaBestHub({
  locale,
  title,
  crumbs,
  years,
  featured,
  jsonLd,
}: {
  locale: "es" | "en";
  title: string;
  crumbs: Crumb[];
  years: number[];
  featured: Array<{ year: number; ranking: BestRanking } | null | "unavailable">;
  jsonLd: React.ReactNode;
}) {
  const t = await getTranslations({ locale, namespace: "best" });
  return (
    <div className="min-h-screen flex flex-col">
      <Header locale={locale} />
      <main id="main" data-sala-publica="" className={`${SALA_BEST_MAIN} gap-12 md:gap-16`}>
        <header className="flex flex-col gap-4">
          <SalaBestBreadcrumbs locale={locale} crumbs={crumbs} />
          <h1 className={H1}>{title}</h1>
          <p className="max-w-prose text-sala-ink-secondary">{t("hub.intro")}</p>
          <SalaBestFormatNav locale={locale} hrefFor={(f) => `/best/${f}`} />
        </header>

        {BEST_FORMATS.map((format, i) => {
          const result = featured[i];
          const unavailable = result === "unavailable";
          const f = unavailable ? null : result;
          return (
            <section key={format} aria-labelledby={`hub-${format}`} className="flex flex-col gap-4">
              <SectionHead
                id={`hub-${format}`}
                href={localeHref(locale, `/best/${format}`)}
                title={t(`formatHub.title.${format}`)}
                more={
                  f ? (
                    <SalaTextLink href={localeHref(locale, `/best/${format}/${f.year}`)}>
                      {t("hub.seeRanking", { year: f.year })}
                    </SalaTextLink>
                  ) : null
                }
              />
              {f ? (
                <SalaBestTopRow
                  items={f.ranking.items}
                  locale={locale}
                  label={`${t("hub.top", { year: f.year })} · ${t(`chip.${format}`)}`}
                />
              ) : unavailable ? (
                <p className={NOTE}>{t("hub.unavailable")}</p>
              ) : null}
              <SalaBestYearNav
                locale={locale}
                format={format}
                years={years}
                label={`${t("hub.years")} · ${t(`chip.${format}`)}`}
              />
            </section>
          );
        })}
      </main>
      <Footer />
      {jsonLd}
    </div>
  );
}

export async function SalaBestFormatHub({
  locale,
  format,
  title,
  crumbs,
  years,
  rankings,
  jsonLd,
}: {
  locale: "es" | "en";
  format: BestFormat;
  title: string;
  crumbs: Crumb[];
  years: number[];
  rankings: Array<BestRanking | null>;
  jsonLd: React.ReactNode;
}) {
  const t = await getTranslations({ locale, namespace: "best" });
  return (
    <div className="min-h-screen flex flex-col">
      <Header locale={locale} />
      <main id="main" data-sala-publica="" className={`${SALA_BEST_MAIN} gap-12 md:gap-16`}>
        <header className="flex flex-col gap-4">
          <SalaBestBreadcrumbs locale={locale} crumbs={crumbs} />
          <h1 className={H1}>{title}</h1>
          <p className="max-w-prose text-sala-ink-secondary">
            {t(`formatHub.description.${format}`, { first: BEST_FIRST_YEAR })} {t("formatHub.intro")}
          </p>
          <p className="max-w-prose sala-type-small text-sala-ink-secondary">{t(`formatHub.criteria.${format}`)}</p>
          <SalaBestFormatNav locale={locale} current={format} hrefFor={(f) => `/best/${f}`} />
        </header>

        {years.map((year, i) => {
          const ranking = rankings[i];
          const show = ranking !== null && isIndexableRanking(ranking.items.length);
          const href = localeHref(locale, `/best/${format}/${year}`);
          return (
            <section key={year} aria-labelledby={`year-${year}`} className="flex flex-col gap-4">
              <SectionHead
                id={`year-${year}`}
                href={href}
                title={t(`title.${format}`, { year })}
                more={<SalaTextLink href={href}>{t("hub.seeRanking", { year })}</SalaTextLink>}
              />
              {show ? (
                <SalaBestTopRow items={ranking.items} locale={locale} label={t("hub.top", { year })} />
              ) : ranking ? (
                <p className={NOTE}>{t("provisional", { count: ranking.items.length })}</p>
              ) : (
                <p className={NOTE}>{t("hub.unavailable")}</p>
              )}
            </section>
          );
        })}

        <SalaBestCta locale={locale} year={years[0]} returnTo={localeHref(locale, `/best/${format}`)} />
      </main>
      <Footer />
      {jsonLd}
    </div>
  );
}
