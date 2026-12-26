/**
 * Sugerencias en «Sala» (fase 8.5): `/suggestions` con la cookie de prueba de
 * `SALA_AJUSTES`. No se envía nada: el envío se contesta aquí.
 */
import { test, expect } from "@playwright/test";
import { expectNoBlockingViolations, expectNoHorizontalScroll, isolateNetwork, open, signIn } from "./helpers";
import es from "../../../messages/es.json";

const PAGE = "[data-sala-suggestions]";
const t = es.suggestions;

test.beforeEach(async ({ context, baseURL }) => {
  await isolateNetwork(context);
  await signIn(context, baseURL!);
});

test("sin la cookie de prueba: la página de siempre, sin «Sala»", async ({ page }) => {
  test.skip(process.env.SALA_AJUSTES === "1", "con SALA_AJUSTES=1 la ven todos");
  await open(page, "/es/suggestions");
  await expect(page.locator(PAGE)).toHaveCount(0);
  await expect(page.getByRole("button", { name: t.submit })).toBeVisible();
});

test.describe("con la cookie de prueba", () => {
  test.beforeEach(async ({ context, baseURL }) => {
    await context.addCookies([
      { name: "kultura_sala_prueba", value: "1", domain: new URL(baseURL!).hostname, path: "/", httpOnly: true, sameSite: "Lax" },
    ]);
  });

  test("al llegar y con errores: axe limpio, foco en el primer campo", async ({ page }) => {
    await open(page, "/es/suggestions");
    await expect(page.locator(PAGE)).toBeVisible();
    await expect(page.getByRole("heading", { level: 1, name: t.title })).toBeVisible();
    await expectNoBlockingViolations(page, "sugerencias en «Sala»");
    await page.getByRole("button", { name: t.submit, exact: true }).click();
    await expect(page.getByRole("textbox", { name: t.subjectLabel })).toBeFocused();
    await expect(page.getByText(t.errorDescriptionShort)).toBeVisible();
    await expectNoBlockingViolations(page, "sugerencias con errores");
  });

  test("sin scroll horizontal a 320 px, al llegar y con errores", async ({ page }) => {
    // Como en el resto de specs: la página se abre ya a 320 (no se redimensiona una cargada a 1440).
    await page.setViewportSize({ width: 320, height: 640 });
    await open(page, "/es/suggestions");
    await expect(page.locator(PAGE)).toBeVisible();
    await expectNoHorizontalScroll(page, 320);
    await page.getByRole("button", { name: t.submit, exact: true }).click();
    await expect(page.getByText(t.errorDescriptionShort)).toBeVisible();
    await expectNoHorizontalScroll(page, 320);
  });

  test("enviado: el aviso recibe el foco y axe limpio", async ({ page }) => {
    await page.route("**/api/suggestions", (route) => route.fulfill({ json: { data: null } }));
    await open(page, "/es/suggestions");
    await page.getByRole("textbox", { name: t.subjectLabel }).fill("Una idea");
    await page.getByRole("textbox", { name: t.descriptionLabel }).fill("Me gustaría ordenar mis listas.");
    await page.getByRole("button", { name: t.submit, exact: true }).click();
    await expect(page.locator('[data-sala-notice="success"]')).toBeFocused();
    await expectNoBlockingViolations(page, "sugerencia enviada");
  });
});
