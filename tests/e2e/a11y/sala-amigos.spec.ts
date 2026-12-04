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
 *
 * AM3: «Buscar personas» con etiqueta a la vista; con una letra no se busca;
 * cada resultado con su estado real (sacado de las listas) y su acción.
 *
 * AM4: «Personas bloqueadas» llega con la página (servidor), con
 * «Desbloquear a @x»; `DELETE /api/friends/blocks` se contesta aquí. «Grupos»
 * es un enlace en la cabecera. El simulado tiene a `bruno_bloqueado`,
 * bloqueado por quien mira (y a `olga_bloquea`, que le bloquea a él: no sale).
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

/** Contesta `POST`/`PATCH`/`DELETE /api/friends` (con `status`) y guarda lo que se envió. */
async function fakeFriendsApi(page: Page, status = 200) {
  const sent: { method: string; body: unknown }[] = [];
  await page.route("**/api/friends", async (route) => {
    const request = route.request();
    if (!["POST", "PATCH", "DELETE"].includes(request.method())) return route.fallback();
    sent.push({ method: request.method(), body: request.postDataJSON() });
    const data = request.method() === "POST" ? { id: "nueva-solicitud" } : null;
    await route.fulfill({
      status,
      contentType: "application/json",
      body: JSON.stringify(status === 200 ? { data } : { error: "boom" }),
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
    expect(h2).toEqual([
      t.shareProfile,
      t.sala.searchTitle,
      t.sala.receivedTitle,
      t.sala.sentTitle,
      t.myFriends,
      t.sala.blockedTitle,
    ]);
    expect(await linksIn(page, t.sala.receivedTitle)).toEqual(["@pau_pide"]);
    expect(await linksIn(page, t.sala.sentTitle)).toEqual(["@nora_pide"]);
    // Por orden alfabético (la base las da por fecha).
    expect(await linksIn(page, t.myFriends)).toEqual(["@lucia_lee", "@marta_amiga"]);
    expect(await linksIn(page, t.sala.blockedTitle)).toEqual(["@bruno_bloqueado"]);
    // El avatar no es enlace: uno por fila.
    await expect(page.locator(`${FRIENDS} li a`)).toHaveCount(5);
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
      named(t.sala.unblockNamed, "bruno_bloqueado"),
      t.groups,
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
    // El velo entra con un fundido y «Ver código QR», debajo y aún con el
    // puntero encima, cambia de color con una transición: a mitad, axe medía
    // su texto oscuro sobre el fondo oscuro (1,07; CI de #388). Se mide
    // cuando todo ha terminado de moverse (docs/tests-intermitentes.md).
    await page.evaluate(() =>
      Promise.all(
        document
          .getAnimations()
          .filter((a) => a.effect?.getTiming().iterations !== Infinity)
          .map((a) => a.finished.catch(() => undefined))
      )
    );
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

  test.describe("AM3 · buscar", () => {
    const field = (page: Page) => page.getByRole("searchbox", { name: t.sala.searchLabel });
    async function search(page: Page, q: string) {
      await field(page).fill(q);
      await page.getByRole("button", { name: t.search, exact: true }).click();
    }
    const results = (page: Page) => page.getByRole("list", { name: t.sala.resultsLabel });

    test("etiqueta a la vista; con una letra no se pide nada y dice que hacen falta 2", async ({ page }) => {
      const peticiones: string[] = [];
      page.on("request", (r) => {
        if (r.url().includes("/api/users/search")) peticiones.push(r.url());
      });
      await openFriends(page);
      await expect(page.locator(`${FRIENDS} label`).filter({ hasText: t.sala.searchLabel })).toBeVisible();
      await search(page, "p");
      await expect(page.getByText(t.sala.searchTooShort)).toBeVisible();
      await expect(field(page)).toBeFocused();
      await expect(page.getByText(t.noUserFound)).toHaveCount(0);
      expect(peticiones).toEqual([]);
    });

    test("cada resultado con su estado real, anunciado, y axe sin bloqueos", async ({ page }) => {
      await openFriends(page);
      // Con Intro desde el campo: el foco se queda en él.
      await field(page).fill("pide");
      await field(page).press("Enter");
      await expect(results(page).getByRole("listitem")).toHaveCount(2);
      await expect(page.getByRole("status").filter({ hasText: "2 personas" })).toHaveCount(1);
      const nora = results(page).getByRole("listitem").filter({ hasText: "@nora_pide" });
      await expect(nora).toContainText(t.requestSentNotice);
      await expect(nora.getByRole("button", { name: named(t.sala.cancelNamed, "nora_pide") })).toBeVisible();
      const pau = results(page).getByRole("listitem").filter({ hasText: "@pau_pide" });
      await expect(pau).toContainText(t.requestReceived);
      await expect(pau.getByRole("button", { name: named(t.sala.acceptNamed, "pau_pide") })).toBeVisible();
      await expect(field(page)).toBeFocused();
      await expectNoBlockingViolations(page, "Amigos con «Sala», resultados de la búsqueda");

      await search(page, "lucia");
      await expect(results(page).getByRole("listitem").filter({ hasText: "@lucia_lee" })).toContainText(t.youAreFriends);
    });

    test("«Añadir amigo»: pasa a «Solicitud enviada», sale en las enviadas y el foco va a «Cancelar solicitud»", async ({ page }) => {
      const sent = await fakeFriendsApi(page);
      await openFriends(page);
      await search(page, "benevi");
      await page.getByRole("button", { name: named(t.sala.addNamed, "benevi") }).click();
      const fila = results(page).getByRole("listitem").filter({ hasText: "@benevi" });
      await expect(fila).toContainText(t.requestSentNotice);
      await expect(fila.getByRole("button", { name: named(t.sala.cancelNamed, "benevi") })).toBeFocused();
      expect(await linksIn(page, t.sala.sentTitle)).toEqual(["@benevi", "@nora_pide"]);
      expect(sent.map((s) => s.method)).toEqual(["POST"]);
    });

    test("si falla «Añadir amigo», lo dice en el resultado y lo anuncia; un solo botón y con el foco", async ({ page }) => {
      await fakeFriendsApi(page, 500);
      await openFriends(page);
      await search(page, "benevi");
      const boton = page.getByRole("button", { name: named(t.sala.addNamed, "benevi") });
      await boton.click();
      await expect(page.getByRole("alert").filter({ hasText: t.sala.sendErrorAgain })).toHaveCount(1);
      await expect(results(page).getByText(t.sala.sendErrorAgain).last()).toBeVisible();
      await expect(boton).toBeFocused();
      // Sin «Reintentar» que repita «Añadir amigo»: el mismo botón vuelve a intentarlo.
      await expect(results(page).getByRole("button", { name: es.errors.tryAgain })).toHaveCount(0);
      await expect(results(page).getByRole("listitem").getByRole("button")).toHaveCount(1);
      await expectNoBlockingViolations(page, "Amigos con «Sala», error en un resultado");
    });

    test("si falla la búsqueda, lo dice y lo anuncia", async ({ page }) => {
      await page.route("**/api/users/search**", (route) =>
        route.fulfill({ status: 500, contentType: "application/json", body: JSON.stringify({ error: { code: "internal" } }) })
      );
      await openFriends(page);
      await search(page, "pide");
      await expect(page.getByRole("alert").filter({ hasText: t.searchError })).toHaveCount(1);
      await expect(page.getByRole("button", { name: es.errors.tryAgain })).toBeVisible();
    });
  });

  test.describe("AM4 · bloqueados y Grupos", () => {
    const UNBLOCK = named(t.sala.unblockNamed, "bruno_bloqueado");

    /** Contesta `DELETE /api/friends/blocks` (con `status`) y guarda lo que se envió. */
    async function fakeBlocksApi(page: Page, status = 200) {
      const sent: unknown[] = [];
      await page.route("**/api/friends/blocks", async (route) => {
        if (route.request().method() !== "DELETE") return route.fallback();
        sent.push(route.request().postDataJSON());
        await route.fulfill({
          status,
          contentType: "application/json",
          body: JSON.stringify(status === 200 ? { data: null } : { error: "boom" }),
        });
      });
      return sent;
    }

    test("los bloqueados llegan con la página, sin pedirlos desde el navegador", async ({ page }) => {
      const pedidos: string[] = [];
      page.on("request", (r) => {
        if (r.url().includes("/api/friends/blocks")) pedidos.push(r.url());
      });
      const response = await page.goto("/es/friends");
      expect(await response!.text()).toContain("bruno_bloqueado");
      await expect(page.getByRole("button", { name: UNBLOCK })).toBeVisible();
      expect(pedidos).toEqual([]);
    });

    test("«Grupos» en la cabecera lleva a /groups", async ({ page }) => {
      await openFriends(page);
      const link = page.locator(`${FRIENDS} header`).getByRole("link", { name: t.groups });
      await expect(link).toHaveAttribute("href", "/es/groups");
    });

    test("desbloquear: sin confirmar, la sección dice que ya no hay nadie, se anuncia y el foco va a su h2", async ({ page }) => {
      const sent = await fakeBlocksApi(page);
      await openFriends(page);
      await page.getByRole("button", { name: UNBLOCK }).click();
      const heading = page.getByRole("heading", { level: 2, name: t.sala.blockedTitle });
      await expect(heading).toBeFocused();
      await expect(page.getByText(t.sala.blockedEmpty)).toBeVisible();
      await expect(page.getByRole("status").filter({ hasText: "@bruno_bloqueado" })).toHaveCount(1);
      expect(sent).toHaveLength(1);
      // axe en la sección: el foco en su h2 desplaza la página y, a 390 px, la barra
      // fija tapa a medias una fila de más arriba (falso positivo de target-size).
      await expectNoBlockingViolations(page, "Amigos con «Sala», tras desbloquear", "[data-sala-friends-blocked]");
    });

    test("si falla desbloquear, la fila se queda, el aviso remite a «Desbloquear» sin «Reintentar» y el foco sigue en el botón", async ({ page }) => {
      await fakeBlocksApi(page, 500);
      await openFriends(page);
      const boton = page.getByRole("button", { name: UNBLOCK });
      await boton.click();
      await expect(page.getByRole("alert").filter({ hasText: t.sala.unblockErrorAgain })).toHaveCount(1);
      const lista = page.getByRole("list", { name: t.sala.blockedTitle });
      await expect(lista.getByText(t.sala.unblockErrorAgain)).toBeVisible();
      await expect(lista.getByRole("button")).toHaveCount(1);
      await expect(boton).toBeFocused();
      await expectNoBlockingViolations(page, "Amigos con «Sala», error al desbloquear", "[data-sala-friends-blocked]");
    });
  });
});
