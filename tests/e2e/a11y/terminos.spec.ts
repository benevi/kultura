/**
 * Términos obligatorios (fase 8.5 En0a).
 *
 * Sin la aceptación de edad y términos guardada en `account_state`, la app no
 * se usa: el layout de `(app)` manda a /welcome con la página de origen como
 * `next`. Si la cuenta ya hizo el onboarding (cuentas de antes de la casilla),
 * /welcome solo enseña la casilla, sin saltar ni progreso, con «Cerrar sesión»
 * como salida. Los metadatos que escribe el propio usuario no cuentan.
 */
import { test, expect } from "@playwright/test";
import { expectNoBlockingViolations, expectNoHorizontalScroll, isolateNetwork, open, signIn } from "./helpers";
import es from "../../../messages/es.json";
import en from "../../../messages/en.json";
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { USER_ID } = require("./fixtures.cjs");
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { SUPABASE_URL } = require("./env.cjs");

const reset = async () => {
  const res = await fetch(`${SUPABASE_URL}/__test/reset`, { method: "POST" });
  expect(res.status).toBe(204);
};

/** Quita la aceptación de la persona de la sesión (como una cuenta anterior a la casilla). */
async function withoutTerms() {
  // Con el onboarding hecho: solo falta la aceptación (las cuentas antiguas).
  const res = await fetch(`${SUPABASE_URL}/rest/v1/account_state?user_id=eq.${USER_ID}`, {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ terms_accepted_at: null, terms_version: null }),
  });
  expect(res.status).toBe(204);
}

test.beforeEach(async ({ context, baseURL }) => {
  await isolateNetwork(context);
  await signIn(context, baseURL!);
  await reset();
});

test.afterEach(reset);

test("con la aceptación guardada, la app se abre como siempre", async ({ page }) => {
  await open(page, "/es/library");
  await expect(page).toHaveURL(/\/es\/library$/);
});

test("sin aceptación: la app lleva a /welcome, que solo pide la casilla", async ({ page }) => {
  await withoutTerms();
  await open(page, "/es/library?status=watching");

  await expect(page).toHaveURL(`/es/welcome?next=${encodeURIComponent("/es/library?status=watching")}`);
  // Se llega rebotado: el foco va al título, que dice por qué.
  await expect(page.getByRole("heading", { level: 1, name: es.onboarding.termsOnlyTitle })).toBeFocused();
  await expect(page.getByText(es.onboarding.termsOnlyBody)).toBeVisible();
  await expect(page.getByText(es.onboarding.termsOnlyDelete.split("{email}")[0])).toBeVisible();
  // Ni nombre, ni «Saltar», ni progreso: solo la casilla y dos salidas.
  await expect(page.getByLabel(es.onboarding.nameLabel)).toHaveCount(0);
  await expect(page.getByRole("button", { name: es.onboarding.skipAll })).toHaveCount(0);
  await expect(page.getByRole("navigation", { name: es.onboarding.progressLabel })).toHaveCount(0);
  await expect(page.getByRole("checkbox")).toBeVisible();
  await expect(page.getByRole("button", { name: es.auth.signOut })).toBeVisible();
  await expectNoBlockingViolations(page, "casilla de términos", "main");

  // Sin marcar no avanza: el foco va a la casilla, que lee el error como
  // descripción (En0e, A39: sin `role="alert"`, que lo hacía oír dos veces).
  await page.getByRole("button", { name: es.onboarding.continue }).click();
  await expect(page.getByText(es.auth.termsRequired)).toBeVisible();
  await expect(page.getByRole("checkbox")).toBeFocused();
  await expect(page.getByRole("checkbox")).toHaveAttribute("aria-invalid", "true");
  await expect(page.getByRole("checkbox")).toHaveAccessibleDescription(es.auth.termsRequired);
  await expect(page.getByRole("alert").filter({ hasText: es.auth.termsRequired })).toHaveCount(0);
  await expectNoBlockingViolations(page, "casilla de términos con error", "main");
});

test("sin aceptación: al marcar la casilla vuelve a la página de origen y ya entra", async ({ page }) => {
  await withoutTerms();
  await open(page, "/es/library?status=watching");
  await expect(page).toHaveURL(/\/es\/welcome\?next=/);
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: es.onboarding.continue }).click();
  await expect(page).toHaveURL(/\/es\/library\?status=watching$/);
});

test("sin aceptación, en inglés también", async ({ page }) => {
  await withoutTerms();
  await open(page, "/en/home");
  await expect(page).toHaveURL(`/en/welcome?next=${encodeURIComponent("/en/home")}`);
  await expect(page.getByRole("heading", { level: 1, name: en.onboarding.termsOnlyTitle })).toBeVisible();
  await expect(page.getByText(en.onboarding.termsOnlyBody)).toBeVisible();
  await expect(page.getByRole("button", { name: en.auth.signOut })).toBeVisible();
  await expectNoBlockingViolations(page, "casilla de términos (en)", "main");
});

test("sin aceptación, a 320 px la casilla cabe sin desplazamiento lateral", async ({ page }) => {
  await withoutTerms();
  await page.setViewportSize({ width: 320, height: 720 });
  await open(page, "/es/home");
  await expect(page).toHaveURL(/\/es\/welcome\?next=/);
  await expectNoHorizontalScroll(page, 320);
  await page.getByRole("button", { name: es.onboarding.continue }).click();
  await expect(page.getByRole("checkbox")).toHaveAttribute("aria-invalid", "true");
  await expectNoHorizontalScroll(page, 320);
  await expectNoBlockingViolations(page, "casilla de términos a 320 px", "main");
});

test("en el login, el botón de Google avisa de que crea la cuenta", async ({ browser, baseURL }) => {
  // Sin sesión: contexto aparte.
  const context = await browser.newContext({ baseURL });
  await isolateNetwork(context);
  const page = await context.newPage();
  await open(page, "/es/login");
  await expect(page.getByRole("button", { name: es.auth.continueWithGoogle })).toHaveAccessibleDescription(
    es.auth.googleCreatesAccount,
  );
  await context.close();
});
