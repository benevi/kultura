/**
 * Ajustes › Avisos con el correo semanal pendiente de confirmar (fase 8.5 Av0c).
 *
 * Antes: interruptor apagado, dos textos que se contradecían («Te enviaremos…»
 * y «Te hemos enviado…») y ninguna forma de anular, aunque el Calendario dice
 * «Reenviar o anular en Ajustes». Ahora: el aviso de pendiente con «Reenviar
 * correo» y «Anular solicitud»; al anular, el foco vuelve al interruptor.
 *
 * Datos del simulado: `cal_correo` es la única persona a la que se ofrece el
 * correo (`WEEKLY_EMAIL_ONLY`, dirección confirmada) y lo pidió hace una hora.
 * `PUT /api/email/preferences` se contesta aquí: no se envía nada.
 */
import { test, expect, type Page } from "@playwright/test";
import { expectNoBlockingViolations, isolateNetwork, open } from "./helpers";
import es from "../../../messages/es.json";
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { CAL_USERS } = require("./calendar-fixtures.cjs");
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { sessionCookie } = require("./session.cjs");
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { SUPABASE_URL } = require("./env.cjs");

const t = es.settings;

/** Contesta los `PUT` con `replies` en orden; guarda lo que se envió. */
async function fakePreferencesApi(page: Page, replies: { status: number; body: unknown }[]) {
  const sent: Record<string, unknown>[] = [];
  await page.route("**/api/email/preferences", async (route) => {
    if (route.request().method() !== "PUT") return route.fallback();
    sent.push(route.request().postDataJSON());
    const r = replies.shift() ?? { status: 500, body: { error: { code: "internal" } } };
    await route.fulfill({ status: r.status, contentType: "application/json", body: JSON.stringify(r.body) });
  });
  return sent;
}

for (const sala of [false, true]) {
  test.describe(sala ? "Ajustes en «Sala»" : "Ajustes de hoy", () => {
    const sw = (page: Page) => page.locator(sala ? "#sala-weekly-email" : "#weekly-email-switch");

    test.beforeEach(async ({ context, baseURL }) => {
      await isolateNetwork(context);
      const host = new URL(baseURL!).hostname;
      await context.addCookies([sessionCookie(SUPABASE_URL, host, CAL_USERS.correo.id)]);
      if (sala) {
        await context.addCookies([
          { name: "kultura_sala_prueba", value: "1", domain: host, path: "/", httpOnly: true, sameSite: "Lax" },
        ]);
      }
    });

    test("pendiente: lo dice, con «Reenviar correo» y «Anular solicitud»", async ({ page }) => {
      await open(page, "/es/settings");
      const email = page.locator("#email");
      await expect(email.getByText(t.weeklyEmailPending)).toBeVisible();
      await expect(email.getByText(t.weeklyEmailHowTo)).toHaveCount(0);
      await expect(sw(page)).not.toBeChecked();
      await expect(email.getByRole("button", { name: t.weeklyEmailResend })).toBeVisible();
      await expect(email.getByRole("button", { name: t.weeklyEmailCancel })).toBeVisible();
      // Solo la sección: el resto de Ajustes lo miran `pages.spec.ts` y `sala-ajustes.spec.ts`.
      await expectNoBlockingViolations(page, `Ajustes con el correo pendiente${sala ? " (Sala)" : ""}`, "#email");
    });

    test("«Reenviar correo» con el tope de 10 minutos: lo dice y deja los botones", async ({ page }) => {
      const sent = await fakePreferencesApi(page, [{ status: 429, body: { error: { code: "rate_limited", message: "cooldown" } } }]);
      await open(page, "/es/settings");
      const resend = page.locator("#email").getByRole("button", { name: t.weeklyEmailResend });
      await resend.focus();
      await page.keyboard.press("Enter");
      await expect(page.locator("#email").getByText(t.weeklyEmailCooldown)).toBeVisible();
      expect(sent).toEqual([expect.objectContaining({ weekly: true })]);
      await expect(resend).toBeFocused();
    });

    test("«Anular solicitud» con el teclado: lo dice y el foco vuelve al interruptor", async ({ page }) => {
      const sent = await fakePreferencesApi(page, [{ status: 200, body: { data: { weekly: false, pending: false, consentedAt: null } } }]);
      await open(page, "/es/settings");
      const email = page.locator("#email");
      await email.getByRole("button", { name: t.weeklyEmailCancel }).focus();
      await page.keyboard.press("Enter");
      await expect(email.getByText(t.weeklyEmailCancelled)).toBeVisible();
      expect(sent).toEqual([expect.objectContaining({ weekly: false })]);
      await expect(email.getByRole("button", { name: t.weeklyEmailCancel })).toHaveCount(0);
      await expect(sw(page)).toBeFocused();
      await expect(email.getByText(t.weeklyEmailHowTo)).toBeVisible();
    });
  });
}
