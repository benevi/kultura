/**
 * Ajustes › bio (fase 8.5 A0): el campo que faltaba. Con `SALA_PERFIL`,
 * «Editar perfil» lleva a Ajustes y la bio no se podía cambiar en ningún
 * sitio. Etiqueta visible, ayuda y contador en la descripción, el tope de la
 * API (`BIO_MAX_LENGTH`), el contador anunciado al llegar al tope y el
 * guardado con «Guardar cambios», como el nombre. axe ya pasa por
 * `/es/settings` en `pages.spec.ts`; aquí, el comportamiento.
 */
import { test, expect } from "@playwright/test";
import { expectNoBlockingViolations, isolateNetwork, open, signIn } from "./helpers";
import es from "../../../messages/es.json";

const MAX = 200;

test.beforeEach(async ({ context, baseURL }) => {
  await isolateNetwork(context);
  await signIn(context, baseURL!);
});

test("la bio se edita en Ajustes: etiqueta, ayuda, contador y tope", async ({ page }) => {
  await open(page, "/es/settings");
  const field = page.getByRole("textbox", { name: es.settings.bio });
  await expect(field).toBeVisible();
  await expect(field).toHaveAttribute("maxlength", String(MAX));
  await expect(field).toHaveAccessibleDescription(`0 de ${MAX} caracteres ${es.settings.bioHint}`);

  // Con teclado: Tab llega al campo y se escribe.
  await field.focus();
  await page.keyboard.type("Cine coreano y manga");
  await expect(page.locator("#bio-count")).toHaveText(`20 de ${MAX} caracteres`);

  // En el tope, el contador se anuncia (antes no: cada tecla sería ruido) y no se pasa.
  await field.fill("a".repeat(MAX));
  await page.keyboard.type("b");
  await expect(field).toHaveValue("a".repeat(MAX));
  await expect(page.locator('[aria-live="polite"].sr-only', { hasText: `${MAX} de ${MAX}` })).toHaveCount(1);

  await expectNoBlockingViolations(page, "/es/settings con la bio llena");
});

test("«Guardar cambios» envía la bio recortada", async ({ page }) => {
  await open(page, "/es/settings");
  await page.getByRole("textbox", { name: es.settings.bio }).fill("  Leo de todo  ");
  const [request] = await Promise.all([
    page.waitForRequest((r) => r.url().endsWith("/api/settings") && r.method() === "PATCH"),
    page.getByRole("button", { name: es.settings.save }).click(),
  ]);
  expect(request.postDataJSON()).toMatchObject({ bio: "Leo de todo" });
});
