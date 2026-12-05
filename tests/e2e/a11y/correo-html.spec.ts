/**
 * HTML de los correos (fase 8.5 Av4): el semanal y el de confirmación, con
 * las plantillas reales (`src/lib/email/*-template.ts`) cargadas con
 * `setContent`, sin servidor. axe con todas las reglas WCAG 2.2 A/AA salvo
 * `landmark-one-main` y `region` (un correo no tiene `main`: el cliente pone
 * el suyo alrededor) y cualquier gravedad cuenta (hoy esas dos son `best-practice` y no entran
 * en las etiquetas WCAG; se dejan fuera por si un día entran). Además: `lang` del
 * documento y de los títulos en otra escritura, un solo `h1`, el botón de
 * 48 px, los enlaces del pie de 24 px o más, sin desplazamiento lateral a 320,
 * `color-scheme: light` aplicado y axe con el sistema en oscuro, y que al
 * abrirlo no se pide nada a la red (sin imágenes remotas ni píxeles). Cómo lo
 * pintan Gmail u Outlook en oscuro (invierten por su cuenta) no lo cubre
 * ninguna prueba: se mira a mano.
 */
import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { AXE_TAGS, expectNoHorizontalScroll } from "./helpers";
import { buildWeeklyEmail, WEEKLY_EMAIL_MAX_ITEMS } from "../../../src/lib/email/weekly-template";
import { buildOptinEmail } from "../../../src/lib/email/optin-template";
import type { CalendarEvent } from "../../../src/lib/calendar/types";
import es from "../../../messages/es.json";
import en from "../../../messages/en.json";

const SITE = "https://kultura.example";

function ev(over: Partial<CalendarEvent>): CalendarEvent {
  return {
    id: `${over.mediaId ?? "tv_1"}:${over.title ?? "x"}:${over.date ?? "x"}`,
    mediaId: "tv_1",
    type: "tv",
    title: "Serie",
    poster: null,
    status: "in_progress",
    kind: "episode",
    date: "2026-12-14",
    precision: "day",
    ...over,
  };
}

const EVENTS: CalendarEvent[] = [
  ev({ title: "The Last of Us", season: 3, episode: 3, episodeName: "Kilómetro cero" }),
  ev({ mediaId: "anime_1", type: "anime", title: "葬送のフリーレン", titleLang: "ja", episode: 24, date: "2026-12-15" }),
  ev({ mediaId: "movie_1", type: "movie", kind: "theatrical", region: "ES", title: "Vengadores: Doomsday", date: "2026-12-18" }),
  ev({ mediaId: "game_1", type: "game", kind: "release", title: "Hollow Knight: Silksong", date: "2026-12-19" }),
];

interface Mail {
  name: string;
  locale: "es" | "en";
  html: string;
  h1: string;
  cta: string;
}

function weekly(locale: "es" | "en", events = EVENTS): Mail {
  const mail = buildWeeklyEmail({
    locale,
    siteUrl: SITE,
    username: "ana",
    events,
    calendarUrl: `${SITE}/${locale}/calendar`,
    settingsUrl: `${SITE}/${locale}/settings#email`,
    unsubscribeUrl: `${SITE}/${locale}/email/unsubscribe?t=v1.a.b`,
  });
  return { name: `semanal ${locale}`, locale, html: mail.html, h1: mail.subject, cta: (locale === "es" ? es : en).email.weekly.cta };
}

function optin(locale: "es" | "en", reason?: "email_changed"): Mail {
  const mail = buildOptinEmail({ locale, username: "ana", confirmUrl: `${SITE}/${locale}/email/confirm?t=v1.a.b`, siteUrl: SITE, reason });
  return { name: `confirmación${reason ? " (dirección nueva)" : ""} ${locale}`, locale, html: mail.html, h1: mail.subject, cta: (locale === "es" ? es : en).email.optin.cta };
}

const MAILS: Mail[] = [
  weekly("es"),
  weekly("en"),
  {
    ...weekly("es", Array.from({ length: WEEKLY_EMAIL_MAX_ITEMS + 2 }, (_, i) => ev({ title: `Serie con un título bastante largo número ${i}`, episode: i + 1 }))),
    name: "semanal es con «y 2 más»",
  },
  optin("es"),
  optin("en"),
  optin("es", "email_changed"),
];

/** Carga el correo sin red: cualquier petición se apunta y se corta. */
async function load(page: Page, html: string): Promise<string[]> {
  const requests: string[] = [];
  await page.route("**/*", (route) => {
    requests.push(route.request().url());
    return route.abort();
  });
  await page.setContent(html, { waitUntil: "load" });
  return requests;
}

async function expectNoViolations(page: Page, label: string) {
  const { violations } = await new AxeBuilder({ page }).withTags(AXE_TAGS).disableRules(["landmark-one-main", "region"]).analyze();
  const report = violations.map((v) => `[${v.impact}] ${v.id}: ${v.nodes.map((n) => n.target.join(" ")).slice(0, 5).join(", ")}`);
  expect(violations, `${label}: violaciones de axe\n${report.join("\n")}`).toEqual([]);
}

for (const mail of MAILS) {
  test(`correo ${mail.name}: axe, lang, h1, botón y pie`, async ({ page }) => {
    const requests = await load(page, mail.html);
    expect(requests, "el correo no pide nada a la red").toEqual([]);
    await expect(page.locator("html")).toHaveAttribute("lang", mail.locale);
    await expect(page.locator("h1")).toHaveCount(1);
    await expect(page.locator("h1")).toHaveText(mail.h1);
    await expect(page.locator("table:not([role=presentation])")).toHaveCount(0);

    const cta = page.getByRole("link", { name: mail.cta });
    await expect(cta).toHaveCount(1);
    const box = await cta.boundingBox();
    expect(box?.height, "botón de 48 px").toBeGreaterThanOrEqual(48);

    // Enlaces del pie (gestionar, baja, RAWG, Privacidad, Aviso legal): 24 px o más (2.5.8).
    const small = await page.locator("a").evaluateAll((links) =>
      links.map((a) => ({ text: a.textContent, h: a.getBoundingClientRect().height })).filter((l) => l.h < 24)
    );
    expect(small, "enlaces de menos de 24 px").toEqual([]);

    await expectNoViolations(page, mail.name);
  });

  test(`correo ${mail.name}: a 320 sin desplazamiento lateral`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 700 });
    await load(page, mail.html);
    await expectNoHorizontalScroll(page, 320);
    await expectNoViolations(page, `${mail.name} a 320`);
  });
}

test("título en otra escritura con su lang (A16)", async ({ page }) => {
  await load(page, weekly("es").html);
  await expect(page.locator('strong[lang="ja"]')).toHaveText("葬送のフリーレン");
});

test("con el sistema en oscuro: color-scheme claro aplicado y axe sin fallos", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  for (const mail of [weekly("en"), optin("en")]) {
    await page.unrouteAll();
    await load(page, mail.html);
    const scheme = await page.evaluate(() => ({
      root: getComputedStyle(document.documentElement).colorScheme,
      meta: document.querySelector('meta[name="color-scheme"]')?.getAttribute("content"),
    }));
    expect(scheme).toEqual({ root: "light", meta: "light" });
    await expectNoViolations(page, `${mail.name} en oscuro`);
  }
});
