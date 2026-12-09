// ============================================================
// KULTURA — Portada en «Sala» (fase 8.5 En5a y En5b, SALA_ENTRADA=1).
//
// Con `1` (y solo con `1`: la portada no lee la cookie, [Q3]) la misma página
// alineada con «Sala»: tema oscuro, cabecera pública de «Sala» encima de la
// imagen con «Entrar» y «Crear cuenta», botones de «Sala» (el de la portada
// con el color de la escena), demo como enlace suelto y el pie de «Sala».
// En5b: la palabra del hero y del pie es el trazado del logo D1, sin
// `kulturaDisplay`; «Crear cuenta» de la cabecera en secundario.
// Lo de hoy (bandera sin `1`) lo fija `Landing-markup.test.tsx`.
// ============================================================

import { describe, it, expect, vi, afterEach } from "vitest";
import type { ReactElement } from "react";
import es from "../../../messages/es.json";
import en from "../../../messages/en.json";

const { intl } = vi.hoisted(() => ({ intl: { locale: "es" as "es" | "en" } }));

function lookup(messages: Record<string, unknown>, ns: string, key: string): unknown {
  return [ns, ...key.split(".")].reduce<unknown>(
    (acc, k) => (acc && typeof acc === "object" ? (acc as Record<string, unknown>)[k] : undefined),
    messages
  );
}

vi.mock("next-intl/server", () => ({
  getLocale: vi.fn(async () => intl.locale),
  setRequestLocale: vi.fn(),
  getTranslations: vi.fn(async (arg: string | { locale: string; namespace: string }) => {
    const ns = typeof arg === "string" ? arg : arg.namespace;
    const loc = typeof arg === "string" ? intl.locale : arg.locale;
    const messages = (loc === "en" ? en : es) as unknown as Record<string, unknown>;
    const t = (key: string, vars?: Record<string, string | number>) => {
      const raw = lookup(messages, ns, key);
      if (typeof raw !== "string") return `${ns}.${key}`;
      return raw.replace(/\{(\w+)\}/g, (_, v: string) => String(vars?.[v] ?? `{${v}}`));
    };
    t.raw = (key: string) => lookup(messages, ns, key);
    return t;
  }),
}));
vi.mock("@/lib/env.server", () => ({
  env: new Proxy({}, { get: (_t, prop) => (prop === "DEMO_USER_EMAIL" ? "demo@example.com" : undefined) }),
}));
// Sin imágenes de la semana: todo sale del respaldo fijo (estable).
vi.mock("@/lib/landing/media", () => ({ getLandingMedia: vi.fn(async () => []) }));
vi.mock("@/app/fonts", () => ({ kulturaDisplay: { variable: "font-landing" } }));
vi.mock("@/components/legal/DataAttribution", () => ({
  renderDataAttribution: async (...args: unknown[]) => <p data-stub="attr" data-args={JSON.stringify(args)} />,
}));
vi.mock("@/components/landing/LandingMotion", () => ({ LandingMotion: () => <canvas data-stub="motion" /> }));
vi.mock("@/components/layout/sala/SalaChromeAssets", () => ({ SalaChromeAssets: () => <i data-stub="sala-assets" /> }));

import HomePage from "@/app/[locale]/page";
import { salaEntradaForAll } from "@/lib/flags/sala";
import { SALA_WORD_BOX } from "@/lib/brand/sala-logo";
import { salaButtonClasses } from "@/components/sala/sala-button-classes";
import { render, screen, within } from "@testing-library/react";

async function renderPage(locale: "es" | "en" = "es") {
  intl.locale = locale;
  return render((await HomePage({ params: Promise.resolve({ locale }) })) as ReactElement);
}

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("salaEntradaForAll", () => {
  it.each([
    [undefined, false],
    ["0", false],
    ["prueba", false],
    ["1", true],
    [" 1 ", true],
  ])("SALA_ENTRADA=%s → %s", (value, expected) => {
    if (value !== undefined) vi.stubEnv("SALA_ENTRADA", value);
    expect(salaEntradaForAll()).toBe(expected);
  });
});

describe("portada en «Sala» (SALA_ENTRADA=1)", () => {
  it("tema oscuro, la cabecera de «Sala» con «Entrar» y «Crear cuenta», y nada de la cabecera de hoy", async () => {
    vi.stubEnv("SALA_ENTRADA", "1");
    const { container } = await renderPage();
    const root = container.querySelector(".kl")!;
    expect(root).toHaveClass("is-sala");
    expect(root).toHaveAttribute("data-theme", "dark");
    expect(container.querySelector(".kl-top, .kl-brand, .kl-btn, .kl-link")).toBeNull();
    const header = container.querySelector("[data-sala-header]") as HTMLElement;
    // Símbolo (< 400 px) y logotipo: los dos dentro del enlace a la portada.
    for (const logo of within(header).getAllByRole("img", { name: "Kultura" })) expect(logo.closest("a")).toHaveAttribute("href", "/es");
    const nav = within(header).getByRole("navigation", { name: es.landing.nav.label });
    expect(within(nav).getByRole("link", { name: es.landing.nav.login })).toHaveAttribute("href", "/es/login?mode=login");
    expect(within(nav).getByRole("link", { name: es.landing.hero.cta })).toHaveAttribute("href", "/es/login?mode=register");
    expect(within(nav).getByRole("link", { name: es.landing.nav.features })).toHaveAttribute("href", "#dentro");
    expect(within(nav).getByRole("link", { name: es.landing.faq.title })).toHaveAttribute("href", "#preguntas");
  });

  it("«Crear cuenta» con botones de «Sala»: arriba, en la portada (color de la escena) y tras las preguntas", async () => {
    vi.stubEnv("SALA_ENTRADA", "1");
    const { container } = await renderPage();
    const ctas = screen.getAllByRole("link", { name: es.landing.hero.cta });
    expect(ctas).toHaveLength(3);
    for (const cta of ctas) {
      expect(cta).toHaveAttribute("href", "/es/login?mode=register");
      expect(cta.className).toMatch(/min-h-sala-target/);
    }
    const hero = container.querySelector(".kl-stage") as HTMLElement;
    expect(within(hero).getByRole("link", { name: es.landing.hero.cta })).toHaveClass("kl-scene-btn");
    // A5: el color de la escena y su tinta siguen en el HTML.
    expect((container.querySelector(".kl") as HTMLElement).style.getPropertyValue("--scene-btn")).not.toBe("");
    // En5b: un solo relleno arriba (el del hero); la cabecera, en contorno.
    const header = container.querySelector("[data-sala-header]") as HTMLElement;
    expect(within(header).getByRole("link", { name: es.landing.hero.cta }).className).toBe(salaButtonClasses("secondary", "px-3 sm:px-6"));
    const faq = container.querySelector("#preguntas")!;
    expect(faq.compareDocumentPosition(ctas[2]) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("la demo sigue siendo un formulario POST, con el enlace suelto de «Sala»", async () => {
    vi.stubEnv("SALA_ENTRADA", "1");
    await renderPage();
    const demo = screen.getByRole("button", { name: es.landing.hero.demo });
    expect(demo.closest("form")).toHaveAttribute("action", "/api/auth/demo");
    expect(demo.closest("form")).toHaveAttribute("method", "post");
    expect(demo.className).toMatch(/min-h-sala-target/);
  });

  it("el `h1` no cambia; «Un día cualquiera» sustituye a «Así funciona» (En6c)", async () => {
    vi.stubEnv("SALA_ENTRADA", "1");
    const { container } = await renderPage();
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(`KULTURA: ${es.landing.hero.lead}`);
    expect(container.querySelector(".kl-how, .kl-step")).toBeNull();
  });

  it("orden (En6d): la comparativa en el puesto 3 y «Lo que hay dentro» después, antes de las preguntas", async () => {
    vi.stubEnv("SALA_ENTRADA", "1");
    const { container } = await renderPage();
    expect([...container.querySelectorAll("main > section")].map((s) => s.id)).toEqual(["", "dia", "comparativa", "dentro", "preguntas"]);
    expect(container.querySelector("#kl-in")).toHaveAttribute("data-reveal");
  });

  it.each(["es", "en"] as const)("«Lo que hay dentro» (En6d, %s): sale «Biblioteca personal», entra «Calendario» con el texto de la página; el «Mantén pulsado» no cambia", async (locale) => {
    vi.stubEnv("SALA_ENTRADA", "1");
    const { container } = await renderPage(locale);
    const m = locale === "en" ? en : es;
    const sec = container.querySelector("#dentro") as HTMLElement;
    const cards = [...sec.querySelectorAll(".kl-card")];
    expect(cards.map((c) => c.querySelector("h3")!.textContent)).toEqual([m.calendar.title, m.landing.features.ai, m.landing.features.friends, m.landing.features.lists]);
    expect(cards[0].querySelector("p")!.textContent).toBe(m.calendar.intro);
    expect(sec.textContent).not.toContain(m.landing.features.library);
    // Textos de la propuesta v3: «Más que una lista», la IA que se pide y la frase del cierre.
    expect(sec.querySelector("h2#kl-in")!.textContent).toBe(m.landing.features.titleSala);
    expect(cards[1].querySelector("p")!.textContent).toBe(m.landing.features.aiDescSala);
    expect(container.querySelector(".kl-closing h2")!.textContent).toBe(m.landing.closing.lead);
    // A31: el carril sigue siendo una lista con nombre (y parada de teclado en móvil).
    expect(sec.querySelector("ul.kl-rail")).toHaveAttribute("aria-labelledby", "kl-in");
    // A6 y A21: el botón con nombre que empieza por lo que se ve y la región fuera de él.
    const hold = within(sec).getByRole("button", { name: m.landing.features.holdLabel });
    expect(hold).toHaveAttribute("aria-pressed", "false");
    expect(hold).toHaveAttribute("aria-describedby", "kl-who-live");
    expect(hold.closest(".kl-hold-wrap")).not.toBeNull();
    const live = sec.querySelector("#kl-who-live")!;
    expect(live).toHaveAttribute("aria-live", "polite");
    expect(hold.contains(live)).toBe(false);
  });

  it.each(["es", "en"] as const)("«Un día cualquiera» (%s): mosaico de cuatro obras con su frase y su pie, sin WebGL", async (locale) => {
    vi.stubEnv("SALA_ENTRADA", "1");
    const { container } = await renderPage(locale);
    const m = locale === "en" ? en : es;
    const typeOf = locale === "en" ? en.media : es.media;
    const sec = container.querySelector("#dia") as HTMLElement;
    expect(within(sec).getByRole("heading", { level: 2, name: m.landing.day.title })).toHaveAttribute("data-reveal");
    expect(sec.querySelector(".kl-day-grid")).toHaveAttribute("data-stagger");
    const items = within(sec).getAllByRole("listitem");
    expect(items).toHaveLength(4);
    const lines = m.landing.day.lines;
    expect(items.map((li) => li.querySelector(".kl-day-line")!.textContent)).toEqual([lines.series, lines.manga, lines.game, lines.book]);
    // Pie de cada obra: título · formato · año (respaldo fijo: serie, manga, juego y libro).
    expect(items.map((li) => li.querySelector(".kl-day-cap")!.textContent)).toEqual([
      `Así aprenderás · ${typeOf.tv} · 2026`,
      `Na Honjaman Level-Up · ${typeOf.manga}`,
      `Pragmata · ${typeOf.game} · 2026`,
      `Fourth Wing · ${typeOf.book} · 2023`,
    ]);
    // Solo `<img>` perezosos con su tamaño (CLS 0), de adorno; ninguno pasa por WebGL.
    for (const img of sec.querySelectorAll("img")) {
      expect(img).toHaveAttribute("alt", "");
      expect(img).toHaveAttribute("loading", "lazy");
      expect(img.getAttribute("width")).toMatch(/^\d+$/);
      expect(img.getAttribute("height")).toMatch(/^\d+$/);
    }
    expect(sec.querySelector(".kl-win, [data-img], canvas")).toBeNull();
    // El libro, entero (sin recorte ni foco) sobre el campo de su color.
    expect(items[3]).toHaveClass("is-whole");
    expect(items[3].style.getPropertyValue("--day-field")).toMatch(/^#[0-9a-f]{6}$/i);
    expect(items[3].querySelector("img")).toHaveClass("kl-day-cover");
    expect(items[3].querySelector("img")!.getAttribute("style")).toBeNull();
  });

  it("la palabra del hero y del pie es el trazado del logo, sin texto visible ni `kulturaDisplay` (En5b)", async () => {
    vi.stubEnv("SALA_ENTRADA", "1");
    const { container } = await renderPage();
    const h1 = screen.getByRole("heading", { level: 1 });
    expect(h1).not.toHaveClass("kl-display");
    const word = h1.querySelector("svg[data-landing-word]")!;
    expect(word).toHaveAttribute("aria-hidden", "true");
    const b = SALA_WORD_BOX;
    expect(word).toHaveAttribute("viewBox", `${b.x} ${b.y} ${b.width} ${b.height}`);
    // El único texto del h1 es el del lector.
    expect([...h1.childNodes].filter((n) => n.nodeType === Node.TEXT_NODE)).toHaveLength(0);
    expect(h1.querySelector(".kl-sr")?.textContent).toBe(`KULTURA: ${es.landing.hero.lead}`);
    expect(container.querySelector(".kl-fword svg[data-landing-word]")).not.toBeNull();
    expect(container.querySelector(".kl-intro [data-sala-logo]")).not.toBeNull();
    expect(container.querySelector(".font-landing")).toBeNull();
    expect(container.querySelector(".kl-display:not(h2):not(h3):not(th)")).toBeNull();
  });

  it("preguntas (En6a): entra la de importar, la primera; sale «¿Qué puedo apuntar?»; el JSON-LD repite lo visible y no lleva precio", async () => {
    vi.stubEnv("SALA_ENTRADA", "1");
    const { container } = await renderPage();
    const faq = container.querySelector("#preguntas") as HTMLElement;
    const qs = [...faq.querySelectorAll("summary")].map((s) => s.textContent!.trim());
    expect(qs).toEqual([es.landing.faq.import.q, es.landing.faq.privacy.q, es.landing.faq.demo.q, es.landing.faq.data.q, es.landing.faq.ai.q]);
    const ld = JSON.parse(container.querySelector('script[type="application/ld+json"]')!.textContent!);
    const app = ld["@graph"].find((n: { "@type": string }) => n["@type"] === "WebApplication");
    expect(app).not.toHaveProperty("offers");
    const page = ld["@graph"].find((n: { "@type": string }) => n["@type"] === "FAQPage");
    expect(page.mainEntity.map((q: { name: string }) => q.name)).toEqual(qs);
  });

  it("pie de «Sala»: logo, legales del idioma, el otro idioma y la atribución en «Sala»", async () => {
    vi.stubEnv("SALA_ENTRADA", "1");
    const { container } = await renderPage("en");
    const footer = container.querySelector("[data-sala-footer]") as HTMLElement;
    expect(within(footer).getByRole("img", { name: "Kultura" })).toBeInTheDocument();
    const nav = within(footer).getByRole("navigation", { name: en.nav.footerNav });
    const links = within(nav).getAllByRole("link");
    expect(links.every((a) => a.getAttribute("href")!.startsWith("/en/") || a.getAttribute("href") === "/es")).toBe(true);
    expect(within(nav).getByRole("link", { name: en.landing.footer.otherLocale })).toHaveAttribute("lang", "es");
    expect(footer.querySelector('[data-stub="attr"]')).toHaveAttribute("data-args", JSON.stringify(["", { sala: true }]));
  });
});
