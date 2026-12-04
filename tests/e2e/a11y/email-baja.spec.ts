/**
 * Baja del correo semanal con un enlace que no vale (fase 8.5 Av0e, A24).
 *
 * Un enlace caducado con firma válida ya da de baja (lo fijan los unitarios
 * de la ruta y la página). Uno roto lo dice y ofrece dos salidas: Ajustes y
 * escribirnos (enlace mailto en la frase, subrayado y con el foco del sitio).
 */
import { test, expect } from "@playwright/test";
import { expectNoBlockingViolations, isolateNetwork, open } from "./helpers";
import es from "../../../messages/es.json";
import en from "../../../messages/en.json";

test.beforeEach(async ({ context }) => {
  await isolateNetwork(context);
});

for (const [locale, m] of [["es", es], ["en", en]] as const) {
  test(`enlace de baja no válido (${locale}): Ajustes y el correo de contacto, sin fallos de axe`, async ({ page }) => {
    await open(page, `/${locale}/email/unsubscribe?status=invalid`);
    await expect(page.getByRole("heading", { level: 1, name: m.email.unsubscribe.invalidTitle })).toBeVisible();
    const mail = page.locator('main a[href^="mailto:"]');
    await expect(mail).toHaveCount(1);
    await expect(mail).toHaveCSS("text-decoration-line", "underline");
    await expect(page.getByRole("link", { name: m.email.unsubscribe.settings })).toHaveAttribute("href", `/${locale}/settings#email`);
    await mail.focus();
    await expect(mail).toBeFocused();
    await expectNoBlockingViolations(page, `baja no válida ${locale}`, "main");
  });
}
