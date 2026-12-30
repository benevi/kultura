// ============================================================
// KULTURA — El ranking de un año en «Sala» (fase 8.5, bandera `SALA_MARCA`).
// En su archivo para que las portadas no carguen el JS de «Compartir». Las
// clases de sus botones salen ya hechas del servidor, por lo mismo.
// ============================================================

import { getTranslations } from "next-intl/server";
import { Header } from "@/components/layout/Header";
import { Footer } from "@/components/layout/Footer";
import { ShareRanking } from "@/components/best/ShareRanking";
import { CONTENIDO, TEXTO, salaButtonClasses } from "@/components/sala/sala-button-classes";
import { isIndexableRanking, type BestFormat, type BestRanking } from "@/lib/best/best-of";
import { localeHref } from "@/lib/best/links";
import type { Crumb } from "@/lib/best/seo";
import {
  H1,
  H2,
  NOTE,
  SALA_BEST_MAIN,
  SalaBestBreadcrumbs,
  SalaBestCta,
  SalaBestFormatNav,
  SalaBestYearNav,
  SalaButtonLink,
} from "./SalaBestParts";
import { SalaBestPodium, SalaBestRankList } from "./SalaBestList";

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
            <ShareRanking
              path={localeHref(locale, path)}
              title={title}
              skin={{
                primary: salaButtonClasses("primary"),
                secondary: salaButtonClasses("secondary"),
                wide: salaButtonClasses("secondary", "col-span-2"),
                content: CONTENIDO,
                text: TEXTO,
              }}
            />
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
