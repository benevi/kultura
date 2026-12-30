// ============================================================
// KULTURA — Listas de /best en «Sala» (fase 8.5, bandera `SALA_MARCA`)
// Top 5 de los hubs, podio y puestos 4 en adelante. Mismo contenido y mismo
// orden que `BestOfList` y `BestTopRow`: un enlace por obra, que cubre su
// tarjeta, y «Guardar» aparte. La portada manda: los videojuegos van en 16:9.
// ============================================================

import { getTranslations } from "next-intl/server";
import { HUB_TOP } from "@/components/best/BestTopRow";
import { bestItemPath, type BestItem } from "@/lib/best/best-of";
import { localeHref, saveHref } from "@/lib/best/links";
import { cn } from "@/lib/utils/index";
import { SalaButtonLink, SalaBestCover } from "./SalaBestParts";

/** Marca en tinta sobre el título, como `SalaWorkCard`. */
const MARK = "px-0.5 [box-decoration-break:clone] [-webkit-box-decoration-break:clone] [overflow-wrap:anywhere]";
const STRETCHED = cn(
  "text-sala-ink no-underline after:absolute after:inset-0 after:content-['']",
  "sala-focused:[outline:none] sala-focused:after:sala-focus",
  "[&>span:last-child]:sala-hover:bg-sala-ink [&>span:last-child]:sala-hover:text-sala-background",
  "forced-colors:[&>span:last-child]:sala-hover:underline",
);

type T = Awaited<ReturnType<typeof getTranslations>>;

/** Todo el ranking es del mismo formato; lo dice el primero. */
const isWide = (items: BestItem[]) => items[0]?.type === "game";

export async function SalaBestTopRow({ items, locale, label }: { items: BestItem[]; locale: string; label: string }) {
  if (items.length === 0) return null;
  const wide = isWide(items);
  return (
    <ol
      aria-label={label}
      className={cn("grid gap-x-2 gap-y-6 sm:gap-x-3 md:gap-x-5", wide ? "grid-cols-2 sm:grid-cols-6" : "grid-cols-3 sm:grid-cols-5")}
    >
      {items.slice(0, HUB_TOP).map((item, i) => (
        <li
          key={item.id}
          className={cn(
            "relative min-w-0",
            i >= 3 && "hidden sm:block",
            // En 16:9, dos grandes arriba y tres debajo (en móvil, una y dos).
            wide && (i === 0 ? "col-span-2 sm:col-span-3" : i === 1 ? "sm:col-span-3" : "sm:col-span-2"),
          )}
        >
          <SalaBestCover
            src={item.poster}
            title={item.title}
            wide={wide}
            sizes={
              wide
                ? "(min-width: 1152px) 560px, (min-width: 640px) 50vw, 92vw"
                : "(min-width: 1152px) 215px, (min-width: 640px) 18vw, 30vw"
            }
            className="mb-2"
          />
          <a href={localeHref(locale, bestItemPath(item))} className={cn(STRETCHED, "line-clamp-3 sala-type-label max-sm:text-sm")}>
            <span className="text-sala-ink-secondary tabular-nums">{i + 1}. </span>
            <span className={MARK}>{item.title}</span>
          </a>
        </li>
      ))}
    </ol>
  );
}

function formatRating(rating: number, locale: string): string {
  return new Intl.NumberFormat(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(rating);
}

function Meta({ item, locale, t }: { item: BestItem; locale: string; t: T }) {
  const rating = item.rating ? formatRating(item.rating, locale) : null;
  if (!item.year && !rating) return null;
  return (
    <p className="sala-type-small text-sala-ink-secondary tabular-nums">
      {item.year ? <span>{item.year}</span> : null}
      {item.year && rating ? <span aria-hidden="true"> · </span> : null}
      {rating ? (
        <span className="font-semibold text-sala-ink">
          <span aria-hidden="true">★ {rating}</span>
          <span className="sr-only">{t("rating", { rating })}</span>
        </span>
      ) : null}
    </p>
  );
}

function Save({ item, locale, t }: { item: BestItem; locale: string; t: T }) {
  return (
    // `relative z-10`: por encima del enlace estirado de la tarjeta.
    <SalaButtonLink variant="secondary" href={saveHref(locale, item)} className="relative z-10 self-start px-4">
      {t.rich("save", {
        title: item.title,
        hidden: (chunks) => <span className="sr-only">{chunks}</span>,
      })}
    </SalaButtonLink>
  );
}

function Genres({ genres }: { genres: string[] }) {
  if (genres.length === 0) return null;
  return (
    <ul className="flex flex-wrap gap-x-2 sala-type-small text-sala-ink-secondary">
      {genres.map((g, i) => (
        <li key={g}>
          {i > 0 ? (
            <span aria-hidden="true" className="mr-2">
              ·
            </span>
          ) : null}
          {g}
        </li>
      ))}
    </ul>
  );
}

/** Puestos 1-3. El #1, más ancho; en móvil ocupa la fila entera. */
export async function SalaBestPodium({ items, locale }: { items: BestItem[]; locale: string }) {
  if (items.length === 0) return null;
  const t = await getTranslations({ locale, namespace: "best" });
  const wide = isWide(items);
  return (
    <ol
      aria-label={t("podium")}
      className={cn(
        "grid grid-cols-2 gap-x-3 gap-y-8 md:gap-x-6",
        wide ? "md:grid-cols-2" : "md:grid-cols-[6fr_5fr_5fr]",
      )}
    >
      {items.slice(0, 3).map((item, i) => {
        const first = i === 0;
        return (
          <li
            key={item.id}
            className={cn(
              "relative flex min-w-0 flex-col gap-3",
              first && "col-span-2",
              first && !wide && "max-md:flex-row max-md:gap-4 md:col-span-1",
              // En 16:9 el #1 va a todo lo ancho, con los datos al lado.
              first && wide && "md:flex-row md:gap-6",
            )}
          >
            <SalaBestCover
              src={item.poster}
              title={item.title}
              wide={wide}
              priority
              sizes={
                wide
                  ? first
                    ? "(min-width: 1152px) 660px, (min-width: 768px) 58vw, 92vw"
                    : "(min-width: 1152px) 560px, 50vw"
                  : first
                    ? "(min-width: 1152px) 400px, (min-width: 768px) 36vw, 40vw"
                    : "(min-width: 1152px) 330px, (min-width: 768px) 30vw, 50vw"
              }
              className={cn(
                "shrink-0",
                !wide && (first ? "max-md:w-2/5 max-md:self-start md:w-full" : "w-full"),
                wide && (first ? "w-full md:w-3/5 md:self-start" : "w-full"),
              )}
            />
            <div className="flex min-w-0 flex-1 flex-col gap-2">
              <span aria-hidden="true" className={cn("sala-type-data leading-none tabular-nums", first && "text-5xl")}>
                {first ? t("sticker") : i + 1}
              </span>
              <h2 className={cn(first ? "sala-type-data" : "sala-type-label")}>
                <a href={localeHref(locale, bestItemPath(item))} className={STRETCHED}>
                  <span className="sr-only">{t("position", { n: i + 1 })}</span>{" "}
                  <span className={MARK}>{item.title}</span>
                </a>
              </h2>
              <Meta item={item} locale={locale} t={t} />
              <div className={cn("flex-col gap-2", first ? "flex" : "hidden md:flex")}>
                <Genres genres={item.genres} />
                {item.synopsis ? (
                  <p className={cn("sala-type-small text-sala-ink-secondary", first ? "line-clamp-3 md:line-clamp-5" : "line-clamp-3")}>
                    {item.synopsis}
                  </p>
                ) : null}
              </div>
              <div className="mt-auto flex pt-1">
                <Save item={item} locale={locale} t={t} />
              </div>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

/** Puestos 4 en adelante: filas con miniatura y sinopsis corta. */
export async function SalaBestRankList({ items, locale }: { items: BestItem[]; locale: string }) {
  const rest = items.slice(3);
  if (rest.length === 0) return null;
  const t = await getTranslations({ locale, namespace: "best" });
  const wide = isWide(items);
  return (
    <ol start={4} aria-label={t("rest", { last: items.length })} className="grid gap-x-8 gap-y-8 lg:grid-cols-2">
      {rest.map((item, i) => {
        const n = i + 4;
        return (
          <li key={item.id} className="relative flex min-w-0 items-start gap-3 md:gap-4">
            <span aria-hidden="true" className="w-8 shrink-0 text-right sala-type-data leading-none tabular-nums text-sala-ink-secondary">
              {n}
            </span>
            <SalaBestCover
              src={item.poster}
              title={item.title}
              wide={wide}
              sizes={wide ? "(min-width: 768px) 176px, 112px" : "(min-width: 768px) 96px, 72px"}
              className={cn("shrink-0", wide ? "w-28 md:w-44" : "w-[4.5rem] md:w-24")}
            />
            <div className="flex min-w-0 flex-1 flex-col gap-1.5">
              <h2 className="sala-type-label">
                <a href={localeHref(locale, bestItemPath(item))} className={STRETCHED}>
                  <span className="sr-only">{t("position", { n })}</span>{" "}
                  <span className={MARK}>{item.title}</span>
                </a>
              </h2>
              <Meta item={item} locale={locale} t={t} />
              {item.synopsis ? <p className="line-clamp-2 sala-type-small text-sala-ink-secondary">{item.synopsis}</p> : null}
              <div className="flex pt-1">
                <Save item={item} locale={locale} t={t} />
              </div>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
