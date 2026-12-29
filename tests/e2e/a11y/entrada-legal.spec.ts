/**
 * Pie legal y primera capa del art. 13 en la entrada (fase 8.5 En0h).
 *
 * Login, contraseña nueva y bienvenida llevan un pie con los documentos
 * legales (un solo `contentinfo`, LSSI art. 10). La primera capa de
 * privacidad va entre la casilla y el botón que crea la cuenta, y también
 * junto a la casilla de /welcome (alta con Google). axe mira la página
 * entera, pie incluido.
 */
import { test, expect, type Page } from "@playwright/test";
import { expectNoBlockingViolations, expectNoHorizontalScroll, isolateNetwork, open, signIn } from "./helpers";
import es from "../../../messages/es.json";
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { USER_ID } = require("./fixtures.cjs");
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { SUPABASE_URL } = require("./env.cjs");

const reset = async () => {
  const res = await fetch(`${SUPABASE_URL}/__test/reset`, { method: "POST" });
  expect(res.status).toBe(204);
};

/** Un solo pie, con la ayuda y los cuatro documentos legales en su orden. */
async function expectLegalFooter(page: Page) {
  const footer = page.getByRole("contentinfo");
  await expect(footer).toHaveCount(1);
  const nav = footer.getByRole("navigation", { name: es.legal.nav.label });
  await expect(nav.getByRole("link")).toHaveText([
    es.legal.nav.help,
    es.legal.nav.privacy,
    es.legal.nav.terms,
    es.legal.nav.notice,
    es.legal.nav.accessibility,
  ]);
}

/** La primera capa va antes del botón dado en el orden del documento. */
async function expectLayerBefore(page: Page, buttonName: string) {
  const layer = page.locator("[data-first-layer]");
  await expect(layer).toBeVisible();
  await expect(layer.getByRole("link")).toHaveAttribute("href", /\/privacy$/);
  const before = await page.evaluate((name) => {
    const l = document.querySelector("[data-first-layer]");
    const b = [...document.querySelectorAll("button")].find((x) => x.textContent?.trim() === name);
    return !!l && !!b && !!(l.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
  }, buttonName);
  expect(before).toBe(true);
}

test.describe("sin sesión", () => {
  test.beforeEach(async ({ context }) => {
    await isolateNetwork(context);
  });

  test("registro: pie legal y primera capa antes de «Crear cuenta»", async ({ page }) => {
    await open(page, "/es/login?mode=register");
    await expectLegalFooter(page);
    await expectLayerBefore(page, es.auth.createAccount);
    await expectNoBlockingViolations(page, "registro con pie");
  });

  test("a 320 px el pie y la primera capa caben sin desplazamiento lateral", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 720 });
    await open(page, "/es/login?mode=register");
    await expectNoHorizontalScroll(page, 320);
  });

  test("entrar y recuperar también llevan el pie, sin primera capa", async ({ page }) => {
    for (const path of ["/es/login", "/es/login?mode=reset"]) {
      await open(page, path);
      await expectLegalFooter(page);
      await expect(page.locator("[data-first-layer]")).toHaveCount(0);
    }
  });
});

test.describe("con sesión", () => {
  test.beforeEach(async ({ context, baseURL }) => {
    await isolateNetwork(context);
    await signIn(context, baseURL!);
    await reset();
  });

  test.afterEach(reset);

  test("contraseña nueva lleva el pie", async ({ page }) => {
    await open(page, "/es/reset-password");
    await expectLegalFooter(page);
    await expectNoBlockingViolations(page, "contraseña nueva con pie");
  });

  test("bienvenida con la casilla pendiente: primera capa y pie con atribución", async ({ page }) => {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/account_state?user_id=eq.${USER_ID}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ terms_accepted_at: null, terms_version: null }),
    });
    expect(res.status).toBe(204);
    await open(page, "/es/home");
    await expect(page).toHaveURL(/\/es\/welcome\?next=/);
    await expectLegalFooter(page);
    await expectLayerBefore(page, es.onboarding.continue);
    await expect(page.getByRole("contentinfo").getByRole("link", { name: /TMDB/ })).toBeVisible();
    await expectNoBlockingViolations(page, "bienvenida con pie");
  });
});
