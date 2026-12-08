/**
 * Fase 8.5 En2: «Elige una contraseña nueva» en «Sala» (bandera SALA_ENTRADA,
 * «prueba» en el CI: se ve con la cookie de prueba). Sin sesión, el enlace que
 * no sirve; con sesión, el formulario y sus errores. axe sobre la página
 * entera, foco, objetivos de 24 px o más y 320 px. El final («Contraseña
 * cambiada») lo cubren las unitarias: aquí la CSP no deja que el navegador
 * llame al Supabase simulado.
 */
import { test, expect, type Page } from "@playwright/test";
import { expectNoBlockingViolations, expectNoHorizontalScroll, isolateNetwork, open, signIn, walkTab } from "./helpers";
import es from "../../../messages/es.json";
import en from "../../../messages/en.json";

async function salaCookie(page: Page, baseURL: string) {
  await page.context().addCookies([
    { name: "kultura_sala_prueba", value: "1", domain: new URL(baseURL).hostname, path: "/", httpOnly: true, sameSite: "Lax" },
  ]);
}

test.beforeEach(async ({ context, page, baseURL }) => {
  await isolateNetwork(context);
  await salaCookie(page, baseURL!);
});

test.describe("sin sesión", () => {
  test("el enlace no sirve: h1 con el foco, la salida y axe", async ({ page }) => {
    await open(page, "/es/reset-password");
    await expect(page.locator("[data-sala-entrada]")).toHaveCount(1);
    const heading = page.getByRole("heading", { level: 1 });
    await expect(heading).toHaveText(es.auth.resetLinkInvalidTitle);
    await expect(heading).toBeFocused();
    await expect(page.locator('[data-sala-reset="invalid"]')).toContainText(es.auth.resetLinkInvalid);
    await expect(page.getByRole("link", { name: es.auth.requestNewLink })).toHaveAttribute("href", /\/es\/login\?mode=reset$/);
    await expect(page.getByRole("main")).toHaveCount(1);
    await expect(page.getByRole("contentinfo")).toHaveCount(1);
    await expectNoBlockingViolations(page, "contraseña nueva sala, enlace que no sirve");
  });

  test("en inglés, con sus textos, y axe", async ({ page }) => {
    await open(page, "/en/reset-password");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(en.auth.resetLinkInvalidTitle);
    await expect(page.getByRole("link", { name: en.auth.requestNewLink })).toBeVisible();
    await expectNoBlockingViolations(page, "contraseña nueva sala en inglés");
  });

  test("a 320 px sin desplazamiento lateral", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 720 });
    await open(page, "/es/reset-password");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(es.auth.resetLinkInvalidTitle);
    await expectNoHorizontalScroll(page, 320);
  });
});

test.describe("con sesión", () => {
  test.beforeEach(async ({ context, baseURL }) => {
    await signIn(context, baseURL!);
  });

  async function openForm(page: Page) {
    await open(page, "/es/reset-password");
    await expect(page.locator('[data-sala-reset="ready"]')).toHaveCount(1);
    await expect(page.getByLabel(es.auth.newPassword, { exact: true })).toBeVisible();
  }

  test("formulario: h1, casilla marcada y axe; con errores, el foco al campo y axe", async ({ page }) => {
    await openForm(page);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(es.auth.newPasswordTitle);
    await expect(page.getByRole("checkbox", { name: es.auth.signOutOthers })).toBeChecked();
    await expectNoBlockingViolations(page, "contraseña nueva sala, formulario");
    await page.getByRole("button", { name: es.auth.savePassword }).click();
    const field = page.getByLabel(es.auth.newPassword, { exact: true });
    await expect(field).toBeFocused();
    await expect(field).toHaveAttribute("aria-invalid", "true");
    await expectNoBlockingViolations(page, "contraseña nueva sala, con errores");
  });

  test("teclado: se recorre entero y cada parada se ve", async ({ page }) => {
    await openForm(page);
    const stops = await walkTab(page, 30);
    expect(stops.filter((s) => s.tag === "input").length, "dos contraseñas y la casilla").toBeGreaterThanOrEqual(3);
    expect(stops.some((s) => s.name.includes(es.auth.savePassword)), "parada en «Guardar contraseña»").toBe(true);
    const hidden = stops.filter((s) => !s.visible || !s.indicator);
    expect(hidden, "paradas sin foco visible").toEqual([]);
  });

  test("botones, campos y enlaces sueltos miden 24 px o más (2.5.8)", async ({ page }) => {
    await openForm(page);
    const small = await page.evaluate(() =>
      [...document.querySelectorAll<HTMLElement>("main button, main input:not([aria-hidden]), header a, footer nav a")]
        .map((el) => {
          const target = el.tagName === "INPUT" && (el as HTMLInputElement).type === "checkbox" ? el.closest("label")! : el;
          const r = target.getBoundingClientRect();
          return { el: `${el.tagName} ${el.textContent?.trim() || el.getAttribute("aria-label") || el.id}`, w: r.width, h: r.height };
        })
        .filter((x) => x.w < 24 || x.h < 24)
    );
    expect(small).toEqual([]);
  });

  test("a 320 px sin desplazamiento lateral", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 720 });
    await openForm(page);
    await expectNoHorizontalScroll(page, 320);
  });

  test("sin la cookie de prueba, la página de hoy", async ({ page }) => {
    await page.context().clearCookies({ name: "kultura_sala_prueba" });
    await open(page, "/es/reset-password");
    await expect(page.locator("[data-sala-entrada]")).toHaveCount(0);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(es.auth.newPasswordTitle);
  });
});
