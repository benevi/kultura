/**
 * Fase 8.5 · 404 pública, 404 raíz, sin conexión y error global con
 * `SALA_MARCA`. Con `0` o `prueba` salen como hoy (nada de «Sala» en el HTML);
 * con `1`, en «Sala», con los mismos textos y enlaces.
 */
// @vitest-environment node
import { describe, it, expect, vi, afterEach } from "vitest";
import fs from "node:fs";
import path from "node:path";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import es from "../../../messages/es.json";
import en from "../../../messages/en.json";
import { SALA_COLOR } from "@/lib/design/sala-tokens";

const MESSAGES = { es, en } as Record<string, unknown>;
const lookup = (locale: string, key: string) =>
  key.split(".").reduce<unknown>((acc, k) => (acc as Record<string, unknown>)[k], MESSAGES[locale]) as string;

vi.mock("next-intl", () => ({
  useLocale: () => "es",
  useTranslations: (ns: string) => (key: string) => lookup("es", `${ns}.${key}`),
}));
vi.mock("next-intl/server", () => ({
  setRequestLocale: () => {},
  getTranslations: async ({ locale, namespace }: { locale: string; namespace: string }) => (key: string) =>
    lookup(locale, `${namespace}.${key}`),
}));
vi.mock("@/app/fonts", () => ({ bricolageGrotesque: { variable: "f-display" }, figtree: { variable: "f-body" } }));
vi.mock("@/components/layout/sala/SalaChromeAssets", () => ({ SalaChromeAssets: () => null }));

import NotFound from "@/app/[locale]/not-found";
import RootNotFound from "@/app/not-found";
import OfflinePage from "@/app/[locale]/offline/page";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

const PAGES: Array<[string, () => Promise<ReactNode> | ReactNode, string[]]> = [
  ["404 pública", () => <NotFound />, ["/es", "/es/best"]],
  ["404 raíz", () => RootNotFound(), ["/es", "/en"]],
  ["sin conexión", () => OfflinePage({ params: Promise.resolve({ locale: "es" }) }), ["/es"]],
];

const html = async (page: () => Promise<ReactNode> | ReactNode) => renderToStaticMarkup(<>{await page()}</>);
const hrefs = (markup: string) => Array.from(markup.matchAll(/href="([^"]+)"/g), (m) => m[1]);

describe.each(PAGES)("%s", (_name, page, links) => {
  it.each(["", "0", "prueba"])("SALA_MARCA=%j: como hoy, sin nada de «Sala»", async (value) => {
    vi.stubEnv("SALA_MARCA", value);
    const markup = await html(page);
    expect(markup).not.toMatch(/sala/);
    expect(markup).toContain("bg-surface-base");
    expect(hrefs(markup)).toEqual(links);
  });

  it("SALA_MARCA=1: «Sala», un main#main, un h1 y los mismos enlaces y textos", async () => {
    vi.stubEnv("SALA_MARCA", "0");
    const off = await html(page);
    vi.stubEnv("SALA_MARCA", "1");
    const markup = await html(page);
    expect(markup.match(/<main/g)).toHaveLength(1);
    expect(markup).toContain('<main id="main" tabindex="-1" data-sala-publica=""');
    expect(markup.match(/<h1/g)).toHaveLength(1);
    expect(hrefs(markup)).toEqual(links);
    // Todo lo que se leía antes se sigue leyendo (el logo añade su nombre en SVG).
    const texts = (m: string) => Array.from(m.matchAll(/>([^<>]+)</g), (x) => x[1]);
    // «kultura» de la cabecera de hoy es ahora el logo en SVG, con su `aria-label`.
    for (const text of texts(off).filter((t) => t !== "kultura")) expect(texts(markup)).toContain(text);
  });
});

describe("404 raíz en «Sala»", () => {
  it("la mitad en inglés lleva lang=\"en\"", async () => {
    vi.stubEnv("SALA_MARCA", "1");
    expect(await html(() => RootNotFound())).toContain('<div lang="en"');
  });
});

describe("error global", () => {
  async function render(flag: string) {
    vi.stubEnv("SALA_ERROR_SKIN", flag === "1" ? "sala" : "hoy");
    vi.resetModules();
    const { default: GlobalError } = await import("@/app/global-error");
    return renderToStaticMarkup(<GlobalError error={new Error("x")} reset={() => {}} />);
  }

  it("sin la marca, los colores y las píldoras de hoy", async () => {
    const markup = await render("0");
    expect(markup).toContain("#0c0d14");
    expect(markup).toContain("#fb40ad");
    expect(markup).toContain("border-radius:9999px");
    expect(markup).toContain("text-align:center");
  });

  it("con la marca, los tokens oscuros de «Sala» y esquinas rectas", async () => {
    const markup = await render("1");
    const { background, ink, inkSecondary, accent, accentInk } = SALA_COLOR.dark;
    for (const hex of [background, ink, inkSecondary, accent, accentInk]) expect(markup).toContain(hex);
    expect(markup).toContain("border-radius:0");
    expect(markup).not.toContain("#fb40ad");
  });

  it("la bandera llega al cliente desde next.config", () => {
    const config = fs.readFileSync(path.resolve(__dirname, "../../../next.config.mjs"), "utf8");
    expect(config).toMatch(/SALA_ERROR_SKIN: process\.env\.SALA_MARCA\?\.trim\(\) === "1"/);
  });
});
