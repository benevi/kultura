/**
 * La campana al abrir Avisos (fase 8.5 Av0a).
 *
 * El layout no se vuelve a pintar al navegar en el cliente: abrir Avisos
 * marcaba todo como leído, pero la campana seguía con «N sin leer» hasta
 * recargar. Además contaba invitaciones a grupo que Avisos no enseña (G0d).
 *
 * Datos del simulado: los dos avisos del usuario se dejan sin leer al empezar
 * (`notifications` se puede escribir y `/__test/reset` lo deshace). Uno es de
 * `lucia_lee`; el otro, de `olga_bloquea`, que tiene un bloqueo con el
 * usuario: no sale en Avisos y la campana no lo cuenta.
 */
import { test, expect, type BrowserContext, type Page } from "@playwright/test";
import { expectNoBlockingViolations, isolateNetwork, open, signIn } from "./helpers";
import es from "../../../messages/es.json";
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { USER_ID } = require("./fixtures.cjs");
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { SUPABASE_URL } = require("./env.cjs");

const reset = async () => expect((await fetch(`${SUPABASE_URL}/__test/reset`, { method: "POST" })).status).toBe(204);

async function markAllUnread() {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/notifications?user_id=eq.${USER_ID}`, {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ read_at: null }),
  });
  expect(res.status).toBe(204);
}

async function salaCookie(context: BrowserContext, baseURL: string) {
  await context.addCookies([
    { name: "kultura_sala_prueba", value: "1", domain: new URL(baseURL).hostname, path: "/", httpOnly: true, sameSite: "Lax" },
  ]);
}

const bell = (page: Page) => page.locator('header a[href$="/notifications"]').first();
const ONE_UNREAD = "Avisos: 1 sin leer";
const NONE = "Avisos";

test.beforeEach(async ({ context, baseURL }) => {
  await isolateNetwork(context);
  await signIn(context, baseURL!);
  await reset();
  await markAllUnread();
});

test.afterEach(reset);

for (const sala of [false, true]) {
  test(`abrir Avisos deja la campana a cero sin recargar${sala ? " (cabecera «Sala»)" : ""}`, async ({ page, context, baseURL }) => {
    if (sala) await salaCookie(context, baseURL!);
    await open(page, "/es/home");
    // La invitación de alguien con bloqueo no cuenta: solo la de lucia_lee.
    await expect(bell(page)).toHaveAccessibleName(ONE_UNREAD);

    // Peticiones RSC a Avisos: la de la navegación y la del `refresh` de la lista.
    let rsc = 0;
    page.on("response", (r) => {
      if (r.request().headers()["rsc"] === "1" && new URL(r.url()).pathname === "/es/notifications") rsc++;
    });
    await bell(page).click();
    await page.waitForURL("**/es/notifications");
    // En Avisos no cuenta nada, ya.
    await expect(bell(page)).toHaveAccessibleName(NONE);
    await expect(bell(page)).toHaveAttribute("aria-current", "page");
    // Lo que estaba sin leer sigue marcado tras el refresco, aunque el servidor ya lo tenga leído.
    await expect.poll(() => rsc, { message: "el refresh de la lista" }).toBeGreaterThanOrEqual(2);
    // Con la cookie, Avisos también va en «Sala» (SALA_AVISOS en «prueba»): ahí es «Nuevo» (Av2).
    const unread = sala ? es.notifications.sala.new : es.notifications.unread;
    await expect(page.locator("main li").filter({ hasText: unread })).toHaveCount(1);
    await expect(page.getByText("olga_bloquea")).toHaveCount(0);
    // En una navegación de cliente el `<title>` puede llegar después del contenido.
    await expect(page).toHaveTitle(new RegExp(es.notifications.title));
    await expectNoBlockingViolations(page, `Avisos recién abiertos${sala ? " (Sala)" : ""}`);

    // Al salir (navegación de cliente, sin recargar), el número es el del servidor: 0.
    await page.locator('header a[href$="/home"], nav a[href$="/home"]').first().click();
    await page.waitForURL("**/es/home");
    await expect(bell(page)).toHaveAccessibleName(NONE);
    await expect(bell(page)).not.toHaveAttribute("aria-current", "page");
  });
}
