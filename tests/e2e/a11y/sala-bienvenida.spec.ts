/**
 * Fase 8.5 En3: la bienvenida en «Sala» (bandera SALA_ENTRADA, «prueba» en el
 * CI: se ve con la cookie de prueba). Cabecera, progreso con texto («Paso X de
 * Y · nombre», a la vista también a 320), nombre con la casilla (alta con
 * Google) y formatos con los botones de Descubrir. axe sobre la página entera,
 * foco al `h1` de cada paso, objetivos de 24 px o más y 320 px. Puntuar y las
 * recomendaciones (En4): rejilla de obras, estrellas con una sola parada
 * (flechas, Inicio y Fin), nota «★ n», contador `status`, importar después.
 */
import { test, expect, type Page } from "@playwright/test";
import { expectNoBlockingViolations, expectNoHorizontalScroll, isolateNetwork, open, signIn, walkTab } from "./helpers";
import es from "../../../messages/es.json";
import en from "../../../messages/en.json";
import { STARTER_RATE_COUNT } from "../../../src/lib/recommendations/starter-titles";
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { USER_ID } = require("./fixtures.cjs");
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { SUPABASE_URL } = require("./env.cjs");

async function salaCookie(page: Page, baseURL: string) {
  await page.context().addCookies([
    { name: "kultura_sala_prueba", value: "1", domain: new URL(baseURL).hostname, path: "/", httpOnly: true, sameSite: "Lax" },
  ]);
}

const reset = async () => {
  const res = await fetch(`${SUPABASE_URL}/__test/reset`, { method: "POST" });
  expect(res.status).toBe(204);
};

/** La persona de la sesión, sin el onboarding hecho (y, si se pide, sin la casilla: alta con Google). */
async function newAccount({ terms }: { terms: boolean }) {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/account_state?user_id=eq.${USER_ID}`, {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(terms ? { onboarded_at: null } : { onboarded_at: null, terms_accepted_at: null, terms_version: null }),
  });
  expect(res.status).toBe(204);
}

/** Escapa lo que tiene significado en una expresión regular. */
const SPECIAL = new Set([...".*+?^${}()|[]/", String.fromCharCode(92)]);
const escape = (text: string) => [...text].map((c) => (SPECIAL.has(c) ? String.fromCharCode(92) + c : c)).join("");

/**
 * «Paso 1 de 4 · Tu nombre». El punto medio es adorno (el lector oye «: » en
 * su lugar, en un `sr-only`): se compara lo que se ve a los lados.
 */
const stepLine = (msgs: typeof es, current: number, total: number, step: keyof typeof es.onboarding.steps) =>
  new RegExp(
    `^${escape(msgs.onboarding.stepOf.replace("{current}", String(current)).replace("{total}", String(total)))} · .*${escape(msgs.onboarding.steps[step])}$`
  );

/** Lo que oye el lector: «Paso 1 de 4: Tu nombre» (sin el punto medio, que es adorno). */
const stepDescription = (msgs: typeof es, current: number, total: number, step: keyof typeof es.onboarding.steps) =>
  new RegExp(
    `^${escape(msgs.onboarding.stepOf.replace("{current}", String(current)).replace("{total}", String(total)))} ?: ${escape(msgs.onboarding.steps[step])}$`
  );

const progress = (page: Page) => page.locator("[data-sala-welcome-progress] p");

test.beforeEach(async ({ context, page, baseURL }) => {
  await isolateNetwork(context);
  await salaCookie(page, baseURL!);
  await signIn(context, baseURL!);
  await reset();
});

test.afterEach(reset);

async function openName(page: Page, path = "/es/welcome") {
  await newAccount({ terms: false });
  await open(page, path);
  await expect(page.locator("[data-sala-welcome]")).toHaveCount(1);
}

async function toFormats(page: Page) {
  await page.getByRole("checkbox", { name: /14/ }).check();
  await page.getByRole("button", { name: es.onboarding.continue, exact: true }).click();
  const heading = page.getByRole("heading", { level: 1, name: es.onboarding.formatsTitle });
  await expect(heading).toBeFocused();
  return heading;
}

test.describe("nombre con la casilla (alta con Google)", () => {
  test("cabecera, progreso a la vista sin `nav`, pie con atribución y axe", async ({ page }) => {
    await openName(page);
    const heading = page.getByRole("heading", { level: 1 });
    await expect(heading).toHaveText(es.onboarding.nameTitle);
    // El progreso describe el `h1`: al llegar el foco se oye en qué paso se está.
    await expect(heading).toHaveAccessibleDescription(stepDescription(es, 1, 4, "name"));
    await expect(page.getByText(es.onboarding.welcomeBadge)).toBeVisible();
    await expect(progress(page)).toBeVisible();
    await expect(progress(page)).toHaveText(stepLine(es, 1, 4, "name"));
    await expect(page.getByRole("navigation", { name: es.onboarding.progressLabel })).toHaveCount(0);
    await expect(page.getByRole("banner").getByRole("button", { name: es.onboarding.skipAll })).toBeVisible();
    await expect(page.getByRole("main")).toHaveCount(1);
    await expect(page.getByRole("contentinfo").getByRole("link", { name: /TMDB/ })).toBeVisible();
    await expect(page.getByRole("group", { name: es.auth.chooseCharacter })).toBeVisible();
    await expectNoBlockingViolations(page, "bienvenida sala, nombre");
  });

  test("sin marcar la casilla, el foco va a ella, inválida, y axe", async ({ page }) => {
    await openName(page);
    await page.getByRole("button", { name: es.onboarding.continue, exact: true }).click();
    const box = page.getByRole("checkbox", { name: /14/ });
    await expect(box).toBeFocused();
    await expect(box).toHaveAttribute("aria-invalid", "true");
    await expectNoBlockingViolations(page, "bienvenida sala, casilla sin marcar");
  });

  test("en inglés, con sus textos, y axe", async ({ page }) => {
    await openName(page, "/en/welcome");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(en.onboarding.nameTitle);
    await expect(progress(page)).toHaveText(stepLine(en, 1, 4, "name"));
    await expectNoBlockingViolations(page, "bienvenida sala en inglés");
  });

  test("teclado: se recorre entero y cada parada se ve", async ({ page }) => {
    await openName(page);
    const stops = await walkTab(page, 40);
    expect(stops.some((s) => s.name.includes(es.onboarding.skipAll)), "parada en «Saltar»").toBe(true);
    expect(stops.some((s) => s.name.includes(es.onboarding.continue)), "parada en «Continuar»").toBe(true);
    const hidden = stops.filter((s) => !s.visible || !s.indicator);
    expect(hidden, "paradas sin foco visible").toEqual([]);
  });

  test("botones, campos y enlaces miden 24 px o más (2.5.8)", async ({ page }) => {
    await openName(page);
    const small = await page.evaluate(() =>
      [...document.querySelectorAll<HTMLElement>("header button, main button, main input:not([aria-hidden]), footer nav a")]
        .map((el) => {
          const input = el as HTMLInputElement;
          const target = el.tagName === "INPUT" && input.type === "checkbox" ? el.closest("label")! : el;
          const r = target.getBoundingClientRect();
          return { el: `${el.tagName} ${el.textContent?.trim() || el.getAttribute("aria-label") || input.value || el.id}`, w: r.width, h: r.height };
        })
        .filter((x) => x.w < 24 || x.h < 24)
    );
    expect(small).toEqual([]);
  });
});

test.describe("formatos", () => {
  test("foco al `h1`, botones con icono y `aria-pressed`, axe; «Atrás» lleva el foco al `h1` del nombre", async ({ page }) => {
    await openName(page);
    await toFormats(page);
    await expect(progress(page)).toHaveText(stepLine(es, 2, 4, "formats"));
    const group = page.getByRole("group", { name: es.onboarding.formatsTitle });
    const buttons = group.getByRole("button");
    await expect(buttons).toHaveCount(7);
    for (const b of await buttons.all()) {
      await expect(b).toHaveAttribute("aria-pressed", "false");
      await expect(b.locator("svg")).toHaveCount(1);
    }
    const anime = group.getByRole("button", { name: es.onboarding.formats.anime });
    await anime.click();
    await expect(anime).toHaveAttribute("aria-pressed", "true");
    await expect(anime.locator("svg")).toHaveCount(2);
    // Con el teclado: Espacio y Enter lo encienden y lo apagan.
    const manga = group.getByRole("button", { name: es.onboarding.formats.manga });
    await manga.focus();
    await page.keyboard.press("Space");
    await expect(manga).toHaveAttribute("aria-pressed", "true");
    await page.keyboard.press("Enter");
    await expect(manga).toHaveAttribute("aria-pressed", "false");
    await expect(page.getByRole("button", { name: es.onboarding.continue, exact: true })).toBeVisible();
    await expectNoBlockingViolations(page, "bienvenida sala, formatos");

    await page.getByRole("button", { name: es.onboarding.back }).click();
    await expect(page.getByRole("heading", { level: 1, name: es.onboarding.nameTitle })).toBeFocused();
    await expect(progress(page)).toHaveText(stepLine(es, 1, 4, "name"));
  });
});

test.describe("a 320 px", () => {
  test.use({ viewport: { width: 320, height: 720 } });

  test("«Paso X de Y» a la vista y sin desplazamiento lateral, en el nombre y en formatos", async ({ page }) => {
    await openName(page);
    await expect(progress(page)).toBeVisible();
    await expect(progress(page)).toHaveText(stepLine(es, 1, 4, "name"));
    await expectNoHorizontalScroll(page, 320);
    await toFormats(page);
    await expect(progress(page)).toBeVisible();
    await expect(progress(page)).toHaveText(stepLine(es, 2, 4, "formats"));
    await expectNoHorizontalScroll(page, 320);
  });
});

test("solo la casilla (En0a): sin progreso ni «Saltar», foco al `h1`, «Cerrar sesión» y axe", async ({ page }) => {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/account_state?user_id=eq.${USER_ID}`, {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ terms_accepted_at: null, terms_version: null }),
  });
  expect(res.status).toBe(204);
  await open(page, "/es/welcome");
  await expect(page.locator("[data-sala-welcome]")).toHaveCount(1);
  await expect(page.getByRole("heading", { level: 1, name: es.onboarding.termsOnlyTitle })).toBeFocused();
  await expect(page.locator("[data-sala-welcome-progress]")).toHaveCount(0);
  await expect(page.getByRole("button", { name: es.onboarding.skipAll })).toHaveCount(0);
  await expect(page.getByRole("button", { name: es.auth.signOut })).toBeVisible();
  await expect(page.getByLabel(es.onboarding.nameLabel)).toHaveCount(0);
  await expectNoBlockingViolations(page, "bienvenida sala, solo la casilla");
});

test("en escritorio (1440), axe en el nombre", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openName(page);
  await expectNoBlockingViolations(page, "bienvenida sala a 1440");
});

async function openRate(page: Page) {
  await newAccount({ terms: true });
  await open(page, "/es/welcome");
  await expect(page.locator("[data-sala-welcome]")).toHaveCount(1);
  const heading = page.getByRole("heading", { level: 1, name: es.onboarding.rateTitle });
  await expect(heading).toBeVisible();
  return heading;
}

const firstStars = (page: Page) => page.locator("[data-sala-rate-stars]").first();

test.describe("puntuar (En4)", () => {
  test("puntuar primero: «Paso 1 de 3 · Tus notas», rejilla de obras, contador `status`, importar después y axe", async ({ page }) => {
    await openRate(page);
    await expect(progress(page)).toHaveText(stepLine(es, 1, 3, "rate"));
    await expect(page.getByRole("button", { name: es.onboarding.skipAll })).toBeVisible();
    const list = page.getByRole("list", { name: es.onboarding.rateTitle });
    await expect(list.getByRole("listitem")).toHaveCount(STARTER_RATE_COUNT);
    await expect(page.locator("[data-sala-rate-count]")).toHaveAttribute("role", "status");
    // «¿Vienes de otra app?» va después de las obras.
    const after = await page.evaluate(() => {
      const l = document.querySelector("[data-sala-list]")!;
      const i = document.querySelector("[data-sala-welcome-import]")!;
      return !!(l.compareDocumentPosition(i) & Node.DOCUMENT_POSITION_FOLLOWING);
    });
    expect(after).toBe(true);
    const next = page.getByRole("button", { name: es.onboarding.toRecommendations });
    await expect(next).toHaveAttribute("aria-disabled", "true");
    await expectNoBlockingViolations(page, "bienvenida sala, puntuar");
  });

  test("estrellas: una sola parada; flechas, Inicio y Fin cambian `aria-checked`; la nota se ve «★ n»", async ({ page }) => {
    await openRate(page);
    const group = firstStars(page);
    const radios = group.getByRole("radio");
    await expect(radios).toHaveCount(5);
    await expect(group.locator('[tabindex="0"]')).toHaveCount(1);
    await radios.first().focus();
    await page.keyboard.press("ArrowRight");
    await expect(radios.nth(0)).toHaveAttribute("aria-checked", "true");
    await page.keyboard.press("ArrowRight");
    await expect(radios.nth(1)).toHaveAttribute("aria-checked", "true");
    await expect(radios.nth(1)).toBeFocused();
    await page.keyboard.press("End");
    await expect(radios.nth(4)).toHaveAttribute("aria-checked", "true");
    await expect(radios.nth(4)).toBeFocused();
    await page.keyboard.press("Home");
    await expect(radios.nth(0)).toHaveAttribute("aria-checked", "true");
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("ArrowRight");
    await expect(radios.nth(3)).toHaveAttribute("aria-checked", "true");
    await expect(group.locator('[tabindex="0"]')).toHaveCount(1);
    const tile = page.locator("[data-sala-rate-tile]").first();
    await expect(tile.locator("[data-sala-rate-score]")).toHaveText("★ 4");
    await expect(page.locator("[data-sala-rate-count]")).toHaveText("1 de 3 notas");
    // Tab sale del grupo: la siguiente parada ya no es una estrella de este título.
    await page.keyboard.press("Tab");
    const inside = await group.evaluate((g) => g.contains(document.activeElement));
    expect(inside).toBe(false);
    await expectNoBlockingViolations(page, "bienvenida sala, puntuar con nota");
  });

  test("tres notas habilitan «Ver mis recomendaciones»; recomendaciones con foco al `h1` y axe", async ({ page }) => {
    await openRate(page);
    const groups = page.locator("[data-sala-rate-stars]");
    for (let i = 0; i < 3; i++) await groups.nth(i).getByRole("radio").nth(3).click();
    const next = page.getByRole("button", { name: es.onboarding.toRecommendations });
    await expect(next).not.toHaveAttribute("aria-disabled", "true");
    await next.click();
    const heading = page.getByRole("heading", { level: 1, name: es.onboarding.recsTitle });
    await expect(heading).toBeFocused();
    await expect(heading).toHaveAccessibleDescription(stepDescription(es, 2, 3, "recs"));
    await expect(progress(page)).toHaveText(stepLine(es, 2, 3, "recs"));
    await expectNoBlockingViolations(page, "bienvenida sala, recomendaciones");
    await page.getByRole("button", { name: es.onboarding.back }).click();
    await expect(page.getByRole("heading", { level: 1, name: es.onboarding.rateTitle })).toBeFocused();
  });

  test("«¿Vienes de otra app?» abierto: importador compacto (sin «Cómo sacarlo»), axe y 320 px", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 720 });
    await openRate(page);
    const panel = page.getByRole("region", { name: es.import.welcome.title });
    const toggle = panel.getByRole("button", { name: es.import.welcome.open });
    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-expanded", "true");
    await expect(panel.getByRole("button", { name: es.import.chooseFile })).toBeVisible();
    await expect(panel.getByRole("heading", { name: es.import.howTo })).toHaveCount(0);
    await expectNoHorizontalScroll(page, 320);
    await expectNoBlockingViolations(page, "bienvenida sala, importar abierto");
  });

  test("en inglés: puntuar con sus textos y axe", async ({ page }) => {
    await newAccount({ terms: true });
    await open(page, "/en/welcome");
    await expect(page.getByRole("heading", { level: 1, name: en.onboarding.rateTitle })).toBeVisible();
    await expect(progress(page)).toHaveText(stepLine(en, 1, 3, "rate"));
    await expect(firstStars(page).getByRole("radio").first()).toHaveAccessibleName("1 star");
    await expectNoBlockingViolations(page, "bienvenida sala, puntuar en inglés");
  });

  test("estrellas, botones y enlaces miden 24 px o más (2.5.8)", async ({ page }) => {
    await openRate(page);
    const small = await page.evaluate(() =>
      [...document.querySelectorAll<HTMLElement>("header button, main button, footer nav a")]
        .map((el) => {
          const r = el.getBoundingClientRect();
          return { el: `${el.tagName} ${el.textContent?.trim() || el.getAttribute("aria-label") || el.id}`, w: r.width, h: r.height };
        })
        .filter((x) => x.w < 24 || x.h < 24)
    );
    expect(small).toEqual([]);
  });

  test("a 320 px, sin desplazamiento lateral en puntuar ni en recomendaciones", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 720 });
    await openRate(page);
    await expect(progress(page)).toBeVisible();
    await expectNoHorizontalScroll(page, 320);
    await page.getByRole("button", { name: es.onboarding.skipStep }).click();
    await expect(page.getByRole("heading", { level: 1, name: es.onboarding.recsTitle })).toBeFocused();
    await expectNoHorizontalScroll(page, 320);
  });

  test("en escritorio (1440), axe en puntuar y en recomendaciones", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await openRate(page);
    await expectNoBlockingViolations(page, "bienvenida sala, puntuar a 1440");
    await page.getByRole("button", { name: es.onboarding.skipStep }).click();
    await expect(page.getByRole("heading", { level: 1, name: es.onboarding.recsTitle })).toBeFocused();
    await expectNoBlockingViolations(page, "bienvenida sala, recomendaciones a 1440");
  });
});

test("sin la cookie de prueba, la bienvenida de hoy", async ({ page }) => {
  await page.context().clearCookies({ name: "kultura_sala_prueba" });
  await newAccount({ terms: false });
  await open(page, "/es/welcome");
  await expect(page.locator("[data-sala-welcome]")).toHaveCount(0);
  await expect(page.getByRole("navigation", { name: es.onboarding.progressLabel })).toHaveCount(1);
});
