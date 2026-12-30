// ============================================================
// KULTURA — /best y sus subrutas en «Sala» (fase 8.5, bandera `SALA_MARCA`)
// Las tres vistas, con los mismos textos, enlaces, orden de encabezados y
// JSON-LD que las de hoy. Los datos los resuelve cada página; aquí no se pide
// nada. Cabecera y pie ya salen en «Sala» con la misma bandera.
// ============================================================

import { getTranslations } from "next-intl/server";
import { Header } from "@/components/layout/Header";
import { Footer } from "@/components/layout/Footer";
import { ShareRanking } from "@/components/best/ShareRanking";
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
  SALA_BEST_MAIN,
  SalaBestBreadcrumbs,
  SalaBestCta,
  SalaBestFormatNav,
  SalaBestYearNav,
  SalaButtonLink,
  SalaTextLink,
} from "./SalaBestParts";
import { SalaBestPodium, SalaBestRankList, SalaBestTopRow } from "./SalaBestList";

/** Aviso en su sitio (vacío, provisional, proveedor caído): panel con borde. */
const NOTE = "max-w-prose border-2 border-sala-border bg-sala-panel p-4 text-sala-ink";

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

export async function SalaBestRanking({
  locale,
  format,
  year,
  title,
  crumbs,
  years,
  ranking,
  updatedLabel,
  jsonLd,
}: {
  locale: "es" | "en";
  format: BestFormat;
  year: number;
  title: string;
  crumbs: Crumb[];
  years: number[];
  ranking: BestRanking;
  updatedLabel: string;
  jsonLd: React.ReactNode;
}) {
  const t = await getTranslations({ locale, namespace: "best" });
  const { items } = ranking;
  const previousYear = years.find((y) => y < year);
  const path = `/best/${format}/${year}`;

  return (
    <div className="min-h-screen flex flex-col">
      <Header locale={locale} />
      <main id="main" data-sala-publica="" className={`${SALA_BEST_MAIN} gap-8 md:gap-12`}>
        <header className="flex flex-col gap-4">
          <SalaBestBreadcrumbs locale={locale} crumbs={crumbs} />
          <h1 className={H1}>{title}</h1>
          <p className="max-w-prose text-sala-ink-secondary">{t(`intro.${format}`, { year })}</p>
          <p className="max-w-prose sala-type-small text-sala-ink-secondary">
            {t(`criteria.${format}`, { year, min: ranking.minVotes ?? 0 })}{" "}
            {t.rich("updated", {
              date: updatedLabel,
              time: (chunks) => <time dateTime={ranking.updatedAt}>{chunks}</time>,
            })}
          </p>
          <div className="flex flex-col gap-3 pt-1">
            <SalaBestFormatNav locale={locale} current={format} hrefFor={(f) => `/best/${f}/${year}`} />
            <SalaBestYearNav locale={locale} format={format} years={years} current={year} />
          </div>
        </header>

        {items.length === 0 ? (
          <section className="flex flex-col items-start gap-4 bg-sala-panel p-6 md:p-8">
            <h2 className={H2}>{t("empty.title", { year })}</h2>
            <p className="max-w-prose text-sala-ink-secondary">
              {t("empty.body", { year, noun: t(`noun.${format}`) })}
            </p>
            {previousYear ? (
              <SalaButtonLink variant="primary" href={localeHref(locale, `/best/${format}/${previousYear}`)}>
                {t("empty.previous", { year: previousYear })}
              </SalaButtonLink>
            ) : null}
          </section>
        ) : (
          <>
            {!isIndexableRanking(items.length) ? (
              <p role="note" className={NOTE}>
                {t("provisional", { count: items.length })}
              </p>
            ) : null}
            <SalaBestPodium items={items} locale={locale} />
            <ShareRanking path={localeHref(locale, path)} title={title} skin="sala" />
            <SalaBestRankList items={items} locale={locale} />
          </>
        )}

        <SalaBestCta locale={locale} year={year} returnTo={localeHref(locale, path)} />
      </main>
      <Footer />
      {jsonLd}
    </div>
  );
}
