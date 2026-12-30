// @vitest-environment jsdom
// Fase 8.5 — /best, /series y /anime en «Sala» (bandera `SALA_MARCA`).
//
// Las huellas (SHA-256 del HTML) se sacaron ANTES del cambio: con la bandera
// apagada o en `prueba` el HTML tiene que quedar EXACTAMENTE igual. Con `1`
// salen las vistas de «Sala», con los mismos enlaces, encabezados y JSON-LD.
// Si cambias a propósito la vista de hoy, actualiza su huella (la da el fallo).
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { createHash } from "node:crypto";
import { renderToStaticMarkup } from "react-dom/server";
import { NextIntlClientProvider } from "next-intl";
import es from "../../../messages/es.json";
import { resolveServer } from "./render-server";

vi.mock("next-intl/server", async () => {
  const { createTranslator } = await import("next-intl");
  const messages = (await import("../../../messages/es.json")).default;
  return {
    getLocale: async () => "es",
    setRequestLocale: () => {},
    getTranslations: async (arg: string | { namespace?: string }) =>
      createTranslator({
        locale: "es",
        messages,
        namespace: (typeof arg === "string" ? arg : arg.namespace) as never,
      }),
  };
});
vi.mock("next/cache", () => ({ unstable_cache: <T,>(fn: T) => fn }));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
}));
vi.mock("@/app/fonts", () => ({ kulturaDisplay: { variable: "font-landing" } }));
vi.mock("@/components/layout/Header", () => ({ Header: () => <header data-testid="header" /> }));
vi.mock("@/components/layout/Footer", () => ({ Footer: () => <footer data-testid="footer" /> }));
vi.mock("@vercel/analytics", () => ({ track: () => {} }));
vi.mock("@/lib/landing/media", () => ({ getLandingMedia: async () => [] }));
vi.mock("@/lib/landing/titles", () => ({ localizeTitles: async (m: unknown[]) => m }));
vi.mock("@/lib/best/best-of", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/lib/best/best-of")>();
  const getBestRanking = async (format: "anime" | "movie" | "tv" | "game", year: number) => {
    // Un año vacío, uno provisional y el resto completos: los tres estados.
    const n = year === 2025 ? 0 : year === 2024 ? 2 : 6;
    return {
      items: Array.from({ length: n }, (_, i) => ({
        id: `${format}_x-${i + 1}`,
        externalId: `x-${i + 1}`,
        type: format,
        title: `Título ${i + 1}`,
        poster: `https://s4.anilist.co/file/cover/${i + 1}.png`,
        year,
        rating: 8.5 - i / 10,
        genres: ["Acción", "Drama"],
        synopsis: `Sinopsis ${i + 1}`,
      })),
      updatedAt: "2026-10-22T05:00:00.000Z",
      minVotes: 100,
    };
  };
  const getFeaturedRanking = async (format: "anime") => ({ year: 2026, ranking: await getBestRanking(format, 2026) });
  return { ...real, getBestRanking, getFeaturedRanking };
});

import BestHubPage from "@/app/[locale]/best/page";
import BestFormatHubPage from "@/app/[locale]/best/[format]/page";
import BestOfPage from "@/app/[locale]/best/[format]/[year]/page";
import SeriesPage from "@/app/[locale]/series/page";
import AnimePage from "@/app/[locale]/anime/page";

async function html(node: unknown): Promise<string> {
  // `series/page` devuelve `<WedgePage />` (async): `resolveServer` la resuelve.
  const tree = await resolveServer((await node) as React.ReactNode);
  return renderToStaticMarkup(
    <NextIntlClientProvider locale="es" messages={es}>
      {tree}
    </NextIntlClientProvider>,
  );
}

const params = <T,>(value: T) => Promise.resolve(value);
const PAGES = {
  hub: () => BestHubPage({ params: params({ locale: "es" }) }),
  formato: () => BestFormatHubPage({ params: params({ locale: "es", format: "game" }) }),
  ranking: () => BestOfPage({ params: params({ locale: "es", format: "anime", year: "2026" }) }),
  provisional: () => BestOfPage({ params: params({ locale: "es", format: "anime", year: "2024" }) }),
  vacio: () => BestOfPage({ params: params({ locale: "es", format: "anime", year: "2025" }) }),
  series: () => SeriesPage({ params: params({ locale: "es" }) }),
  anime: () => AnimePage({ params: params({ locale: "es" }) }),
};
const NAMES = Object.keys(PAGES) as (keyof typeof PAGES)[];

const ENV = process.env.SALA_MARCA;
beforeAll(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-30T10:00:00Z"));
});
afterEach(() => {
  delete process.env.SALA_MARCA;
});
afterAll(() => {
  vi.useRealTimers();
  if (ENV !== undefined) process.env.SALA_MARCA = ENV;
});

const BEFORE: Record<keyof typeof PAGES, string> = {
  hub: "8fd44a61d5c7c2e87aaf70675090ddf7e6701c39a2463d36ec3f190d4a9c5a1d",
  formato: "ce85f82e274847b3baa8ead2e9773fc99c1df10eb3923fd44fa5ce4d6f7e9350",
  ranking: "7856467b0df71dc44dc6347ba83a700d54a94bc56b09bff9d350a20e72244aac",
  provisional: "d3f3c8034e2f7e358ab27fd685e910f0722cbb6d6a63602f308eb48db17e7ab4",
  vacio: "0c70f3c1ae9e8ed142b6dccf17f5a0e5e10d773a5f371a33cf3f1d47d1c0fc8c",
  series: "cce8c71d19a5a612b78aabd8605833fe779d487740ce3ecebffd51a718b31f7b",
  anime: "cbc3d4cf8189b30817c3a5e4dd441c8a8b4dce23ede0a916cb6e3f4922bacb38",
};

describe.each([undefined, "0", "prueba"])("de hoy (SALA_MARCA=%s)", (flag) => {
  it.each(NAMES)("%s: el HTML no cambia", async (name) => {
    if (flag === undefined) delete process.env.SALA_MARCA;
    else process.env.SALA_MARCA = flag;
    const markup = await html(PAGES[name]());
    expect(createHash("sha256").update(markup).digest("hex")).toBe(BEFORE[name]);
  });
});

/** Lo que no puede cambiar de piel: enlaces, encabezados, datos estructurados y textos de imagen. */
function content(markup: string) {
  const doc = new DOMParser().parseFromString(markup, "text/html");
  const text = (e: Element) => (e.textContent ?? "").replace(/\s+/g, " ").trim();
  const all = (selector: string) => [...doc.querySelectorAll(selector)];
  return {
    links: all("main a").map((a) => [a.getAttribute("href"), text(a)]),
    headings: all("h1, h2, h3").map((h) => `${h.tagName} ${text(h)}`),
    jsonLd: all('script[type="application/ld+json"]').map(text),
    alts: all("main img").map((i) => i.getAttribute("alt")),
  };
}

describe("en «Sala» (SALA_MARCA=1)", () => {
  it.each(NAMES)("%s: mismo contenido con otra piel", async (name) => {
    const before = await html(PAGES[name]());
    process.env.SALA_MARCA = "1";
    const after = await html(PAGES[name]());
    expect(after).toContain("sala-");
    expect(content(after)).toEqual(content(before));
  });
});
