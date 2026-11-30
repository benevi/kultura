/**
 * Amigos con «Sala» (fase 8.5 AM1): `h1` y un `h2` por sección (solicitudes
 * recibidas · enviadas · «Mis amigos»), listas con nombre, «Mis amigos» por
 * orden alfabético, «Cancelar solicitud» en las enviadas y «Dejar de ser
 * amigos» confirmado. La red arranca con `SALA_AMIGOS=prueba` (`env.cjs`) y
 * este spec entra con la cookie de prueba; con `SALA_AMIGOS=1` también pasa
 * (salvo el caso «sin cookie»).
 *
 * Datos del simulado: amigas `lucia_lee` y `marta_amiga`, una solicitud
 * recibida de `pau_pide` y una enviada a `nora_pide`. `PATCH` y `DELETE` de
 * `/api/friends` se contestan aquí (no se cambian los datos del simulado
 * entre pruebas): se mira qué se envía.
 *
 * AM2: «Invitar» (su `h2`, «Invitar amigos» y «Ver código QR»). El QR se
 * genera en el navegador: al pulsar no sale ninguna petición fuera de la app
 * y su código (`uqr`) no se descarga hasta entonces.
 */
import { test, expect, type BrowserContext, type Page } from "@playwright/test";
import { expectNoBlockingViolations, expectNoHorizontalScroll, isolateNetwork, open, signIn, walkTab } from "./helpers";
import es from "../../../messages/es.json";

const FRIENDS = "[data-sala-friends]";
const t = es.friends;
const named = (template: string, username: string) => template.replace("{username}", username);

async function salaCookie(context: BrowserContext, baseURL: string) {
  await context.addCookies([
    { name: "kultura_sala_prueba", value: "1", domain: new URL(baseURL).hostname, path: "/", httpOnly: true, sameSite: "Lax" },
  ]);
}

/** Contesta `PATCH`/`DELETE /api/friends` (con `status`) y guarda lo que se envió. */
async function fakeFriendsApi(page: Page, status = 200) {
  const sent: { method: string; body: unknown }[] = [];
  await page.route("**/api/friends", async (route) => {
    const request = route.request();
    if (request.method() !== "PATCH" && request.method() !== "DELETE") return route.fallback();
    sent.push({ method: request.method(), body: request.postDataJSON() });
    await route.fulfill({
      status,
      contentType: "application/json",
      body: JSON.stringify(status === 200 ? { data: null } : { error: "boom" }),
    });
  });
  return sent;
}

async function openFriends(page: Page) {
  await open(page, "/es/friends");
  await expect(page.locator(FRIENDS)).toBeVisible();
}

const linksIn = (page: Page, list: string) =>
  page.getByRole("list", { name: list }).getByRole("link").allTextContents();

test.beforeEach(async ({ context, baseURL }) => {
  await isolateNetwork(context);
  await signIn(context, baseURL!);
});

test.describe("sin la cookie de prueba", () => {
  test.skip(process.env.SALA_AMIGOS === "1", "con SALA_AMIGOS=1 la ven todos");

  test("Amigos de hoy, sin «Sala» ni sus hojas", async ({ page }) => {
    await open(page, "/es/friends");
    await expect(page.locator(FRIENDS)).toHaveCount(0);
    await expect(page.getByRole("heading", { name: t.pendingRequests })).toBeVisible();
    const salaSheets = await page.$$eval('link[rel="stylesheet"]', (links) =>
      links.map((l) => (l as HTMLLinkElement).href).filter((href) => /sala/i.test(href))
    );
    expect(salaSheets, "hojas de «Sala» en Amigos de hoy").toEqual([]);
  });
});

test.describe("con la cookie de prueba", () => {
  test.beforeEach(async ({ context, baseURL }) => {
    await salaCookie(context, baseURL!);
  });

  test("un h1, un h2 por sección, listas con nombre y axe sin bloqueos", async ({ page }) => {
    await openFriends(page);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(t.title);
    const h2 = (await page.locator(`${FRIENDS} h2`).allTextContents()).map((s) => s.trim());
    expect(h2).toEqual([t.shareProfile, t.sala.receivedTitle, t.sala.sentTitle, t.myFriends]);
    expect(await linksIn(page, t.sala.receivedTitle)).toEqual(["@pau_pide"]);
    expect(await linksIn(page, t.sala.sentTitle)).toEqual(["@nora_pide"]);
    // Por orden alfabético (la base las da por fecha).
    expect(await linksIn(page, t.myFriends)).toEqual(["@lucia_lee", "@marta_amiga"]);
    // El avatar no es enlace: uno por fila.
    await expect(page.locator(`${FRIENDS} li a`)).toHaveCount(4);
    await expectNoBlockingViolations(page, "Amigos con «Sala»");
  });

  for (const width of [320, 375]) {
    test(`reflow a ${width} px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      await openFriends(page);
      await expectNoHorizontalScroll(page, width);
    });
  }

  test("teclado: cada acción se alcanza y cada parada se ve", async ({ page }) => {
    await openFriends(page);
    const stops = await walkTab(page, 80);
    for (const name of [
      named(t.sala.acceptNamed, "pau_pide"),
      named(t.sala.declineNamed, "pau_pide"),
      named(t.sala.cancelNamed, "nora_pide"),
      named(t.sala.unfriendNamed, "lucia_lee"),
      es.invite.share,
      t.sala.showQr,
    ]) {
      expect(stops.some((s) => s.name.includes(name)), `parada en «${name}»`).toBe(true);
    }
    const hidden = stops.filter((s) => !s.visible || !s.indicator);
    expect(hidden, "paradas sin foco visible").toEqual([]);
  });

  test("aceptar: pasa a «Mis amigos» en su sitio, se anuncia y el foco va a «Mis amigos»", async ({ page }) => {
    const sent = await fakeFriendsApi(page);
    await openFriends(page);
    await page.getByRole("button", { name: named(t.sala.acceptNamed, "pau_pide") }).click();
    await expect(page.getByRole("list", { name: t.sala.receivedTitle })).toHaveCount(0);
    expect(await linksIn(page, t.myFriends)).toEqual(["@lucia_lee", "@marta_amiga", "@pau_pide"]);
    await expect(page.getByRole("status").filter({ hasText: t.nowFriends })).toHaveCount(1);
    await expect(page.getByRole("heading", { name: t.myFriends })).toBeFocused();
    expect(sent).toEqual([{ method: "PATCH", body: { friendshipId: expect.any(String), action: "accept" } }]);
  });

  test("cancelar una solicitud enviada: sin confirmar, desaparece y se anuncia", async ({ page }) => {
    const sent = await fakeFriendsApi(page);
    await openFriends(page);
    await page.getByRole("button", { name: named(t.sala.cancelNamed, "nora_pide") }).click();
    await expect(page.getByRole("alertdialog")).toHaveCount(0);
    await expect(page.getByRole("list", { name: t.sala.sentTitle })).toHaveCount(0);
    await expect(page.getByRole("status").filter({ hasText: t.requestCancelled })).toHaveCount(1);
    expect(sent.map((s) => s.method)).toEqual(["DELETE"]);
  });

  test("«Dejar de ser amigos» se confirma; cancelar devuelve el foco al botón", async ({ page }) => {
    const sent = await fakeFriendsApi(page);
    await openFriends(page);
    const boton = page.getByRole("button", { name: named(t.sala.unfriendNamed, "lucia_lee") });
    await boton.click();
    const dialogo = page.getByRole("alertdialog");
    await expect(dialogo).toContainText(named(t.unfriendConfirmTitle, "lucia_lee"));
    await expectNoBlockingViolations(page, "Confirmar dejar de ser amigos");
    await dialogo.getByRole("button", { name: es.common.cancel }).click();
    await expect(boton).toBeFocused();
    expect(sent).toEqual([]);

    await boton.click();
    await page.getByRole("alertdialog").getByRole("button", { name: t.unfriend }).click();
    await expect(page.getByRole("alertdialog")).toHaveCount(0);
    expect(await linksIn(page, t.myFriends)).toEqual(["@marta_amiga"]);
    await expect(page.getByRole("button", { name: named(t.sala.unfriendNamed, "marta_amiga") })).toBeFocused();
    expect(sent.map((s) => s.method)).toEqual(["DELETE"]);
  });

  test("si falla una acción, la fila se queda y el error se ve y se anuncia", async ({ page }) => {
    await fakeFriendsApi(page, 500);
    await openFriends(page);
    await page.getByRole("button", { name: named(t.sala.declineNamed, "pau_pide") }).click();
    await expect(page.getByRole("alert").filter({ hasText: t.declineError })).toHaveCount(1);
    await expect(page.getByRole("list", { name: t.sala.receivedTitle }).getByText(t.declineError)).toBeVisible();
    expect(await linksIn(page, t.sala.receivedTitle)).toEqual(["@pau_pide"]);
    await expectNoBlockingViolations(page, "Amigos con «Sala», error en una fila");
  });

  test("AM2 · el QR se genera en el navegador, con el enlace a la vista, y nada sale de la app", async ({ page, baseURL }) => {
    const origin = new URL(baseURL!).origin;
    const fuera: string[] = [];
    page.on("request", (r) => {
      const u = new URL(r.url());
      if (u.origin !== origin && !u.hostname.match(/^(localhost|127\.0\.0\.1)$/)) fuera.push(r.url());
    });
    await openFriends(page);
    await expect(page.getByRole("heading", { level: 2, name: t.shareProfile })).toBeVisible();
    await expect(page.getByRole("button", { name: es.invite.share })).toBeVisible();

    const boton = page.getByRole("button", { name: t.sala.showQr });
    await boton.click();
    const dialogo = page.getByRole("dialog", { name: t.sala.qrTitle });
    await expect(dialogo.getByRole("img", { name: t.sala.qrImageLabel })).toBeVisible();
    const enlace = dialogo.getByRole("textbox", { name: t.sala.linkLabel });
    await expect(enlace).toHaveValue(/\/es\/u\/[^?]+\?ref=/);
    await expect(enlace).toHaveAttribute("readonly", "");
    await expectNoBlockingViolations(page, "QR de la invitación");

    await page.keyboard.press("Escape");
    await expect(dialogo).toHaveCount(0);
    await expect(boton).toBeFocused();
    expect(fuera, "peticiones fuera de la app").toEqual([]);
  });

  test("AM2 · «Invitar amigos» sin hoja de compartir copia el enlace y lo anuncia", async ({ page, context, baseURL }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"], { origin: new URL(baseURL!).origin });
    await page.addInitScript(() => {
      // Sin hoja nativa (escritorio): copia.
      Object.defineProperty(navigator, "share", { value: undefined, configurable: true });
    });
    await openFriends(page);
    await page.getByRole("button", { name: es.invite.share }).click();
    await expect(page.getByRole("status").filter({ hasText: es.invite.copied })).toHaveCount(1);
    const copiado = await page.evaluate(() => navigator.clipboard.readText());
    expect(copiado).toMatch(/\/es\/u\/[^?]+\?ref=/);
  });
});
