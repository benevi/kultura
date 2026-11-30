/**
 * Invitaciones a grupo en Avisos (fase 8.5 G0a, fuera de bandera).
 *
 * Abrir Avisos marca todo como leído; antes, «Aceptar» y «Rechazar» solo
 * salían en avisos sin leer, así que a la segunda visita la invitación
 * quedaba pendiente para siempre. Ahora salen mientras la invitación siga
 * pendiente, leído o no.
 *
 * Datos del simulado: `lucia_lee` invitó al usuario a «Club privado», un grupo
 * privado que aún no puede leer (no está en `groups`); el aviso ya está leído
 * y la invitación, pendiente. `PATCH`/`DELETE` de la invitación se contestan
 * aquí (el simulado no cambia sus datos): se mira qué se envía y qué se dice.
 */
import { test, expect, type Page } from "@playwright/test";
import { expectNoBlockingViolations, expectNoHorizontalScroll, isolateNetwork, open, signIn } from "./helpers";
import es from "../../../messages/es.json";
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { GROUP_INVITATION_ID } = require("./fixtures.cjs");

const t = es.notifications;
const GROUP = "Club privado";
const named = (template: string) => template.replace("{group}", GROUP);

/** Contesta la invitación con `status` y el cuerpo de error de la API; guarda los métodos. */
async function fakeInvitationApi(page: Page, status = 200, error?: { code: string; message?: string }) {
  const sent: string[] = [];
  await page.route(`**/api/groups/invitations/${GROUP_INVITATION_ID}`, async (route) => {
    sent.push(route.request().method());
    await route.fulfill({
      status,
      contentType: "application/json",
      body: JSON.stringify(status < 400 ? { data: null } : { error }),
    });
  });
  return sent;
}

test.beforeEach(async ({ context, baseURL }) => {
  await isolateNetwork(context);
  await signIn(context, baseURL!);
});

test("una invitación pendiente con el aviso ya leído se puede aceptar o rechazar", async ({ page }, info) => {
  await open(page, "/es/notifications");
  const accept = page.getByRole("button", { name: named(t.acceptInvite) });
  await expect(accept).toBeVisible();
  await expect(page.getByRole("button", { name: named(t.rejectInvite) })).toBeVisible();
  // Un grupo privado no se puede abrir antes de aceptar: su nombre no enlaza (antes, 404).
  await expect(page.getByText(GROUP)).toBeVisible();
  await expect(page.getByRole("link", { name: GROUP })).toHaveCount(0);
  await expectNoBlockingViolations(page, "Avisos con una invitación a grupo");
  await expectNoHorizontalScroll(page, info.project.use.viewport!.width);
});

test("Aceptar con el teclado: PATCH, lo dice y el foco va al texto", async ({ page }) => {
  const sent = await fakeInvitationApi(page);
  await open(page, "/es/notifications");
  const accept = page.getByRole("button", { name: named(t.acceptInvite) });
  await accept.focus();
  await page.keyboard.press("Enter");
  const status = page.getByRole("status").filter({ hasText: named(t.inviteAcceptedNamed) });
  await expect(status).toBeVisible();
  await expect(status).toBeFocused();
  await expect(page.getByRole("button", { name: named(t.acceptInvite) })).toHaveCount(0);
  expect(sent).toEqual(["PATCH"]);
});

test("Rechazar: DELETE y lo dice", async ({ page }) => {
  const sent = await fakeInvitationApi(page);
  await open(page, "/es/notifications");
  await page.getByRole("button", { name: named(t.rejectInvite) }).click();
  await expect(page.getByRole("status").filter({ hasText: named(t.inviteRejectedNamed) })).toBeFocused();
  expect(sent).toEqual(["DELETE"]);
});

test("un fallo se anuncia y deja los botones para reintentar", async ({ page }) => {
  await fakeInvitationApi(page, 500, { code: "internal" });
  await open(page, "/es/notifications");
  const accept = page.getByRole("button", { name: named(t.acceptInvite) });
  await accept.click();
  await expect(page.getByRole("alert").filter({ hasText: t.inviteActionError })).toBeVisible();
  await expect(accept).toBeEnabled();
  await expectNoBlockingViolations(page, "Avisos: error al aceptar");
});

test("ya respondida en otra pestaña: lo dice, sin botones, con el foco en el aviso", async ({ page }) => {
  await fakeInvitationApi(page, 409, { code: "conflict", message: "invitation_resolved" });
  await open(page, "/es/notifications");
  await page.getByRole("button", { name: named(t.acceptInvite) }).click();
  const alert = page.getByRole("alert").filter({ hasText: t.inviteResolved });
  await expect(alert).toBeFocused();
  await expect(page.getByRole("button", { name: named(t.acceptInvite) })).toHaveCount(0);
});
