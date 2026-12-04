/**
 * Grupos con «Sala» (fase 8.5 G1): `h1` «Grupos» y dos vistas en la URL
 * («Mis grupos» `/groups`, «Descubrir» `/groups?ver=descubrir`) con
 * `aria-current`; las invitaciones pendientes con «Aceptar» / «Rechazar»
 * (el nombre accesible dice a qué grupo); «Mis grupos» por orden alfabético,
 * el nombre como único enlace, «Propietario», número de miembros y
 * «privado»; «Crear grupo» en un `SalaDialog`. La red arranca con
 * `SALA_GRUPOS=prueba` (`env.cjs`) y este spec entra con la cookie de
 * prueba; con `SALA_GRUPOS=1` también pasa (salvo el caso «sin cookie»).
 *
 * Datos del simulado: «Club de cine» (del usuario, 3 miembros), «Club de
 * lectura» (público, de `lucia_lee`, 4 miembros) y «Club secreto» (privado,
 * 27 miembros); una invitación pendiente de `lucia_lee` a «Club privado»,
 * que aún no se puede abrir (sin enlace). Aceptar y crear se contestan aquí:
 * se mira qué se envía.
 */
import { test, expect, type BrowserContext, type Page } from "@playwright/test";
import { expectNoBlockingViolations, expectNoHorizontalScroll, isolateNetwork, open, signIn, walkTab } from "./helpers";
import es from "../../../messages/es.json";

const GROUPS = "[data-sala-groups]";
const t = es.groups;
const tn = es.notifications;
const tf = es.friends;
const named = (template: string, group: string) => template.replace("{group}", group);

async function salaCookie(context: BrowserContext, baseURL: string) {
  await context.addCookies([
    { name: "kultura_sala_prueba", value: "1", domain: new URL(baseURL).hostname, path: "/", httpOnly: true, sameSite: "Lax" },
  ]);
}

/** Contesta aceptar/rechazar una invitación (con `status`) y guarda lo que se envió. */
async function fakeInvitationApi(page: Page, status = 200) {
  const sent: string[] = [];
  await page.route("**/api/groups/invitations/*", async (route) => {
    sent.push(route.request().method());
    await route.fulfill({
      status,
      contentType: "application/json",
      body: JSON.stringify(status === 200 ? { data: null } : { error: { code: "internal", message: "boom" } }),
    });
  });
  return sent;
}

/** Contesta `POST /api/groups` con el grupo nuevo y guarda el cuerpo. */
async function fakeCreateApi(page: Page) {
  const sent: unknown[] = [];
  await page.route("**/api/groups", async (route) => {
    if (route.request().method() !== "POST") return route.fallback();
    const body = route.request().postDataJSON() as { name: string; description?: string; is_public: boolean; icon: string | null };
    sent.push(body);
    await route.fulfill({
      status: 201,
      contentType: "application/json",
      body: JSON.stringify({
        data: {
          id: "00000000-0000-4000-8000-0000000000e1",
          ownerId: "00000000-0000-4000-8000-000000000001",
          name: body.name,
          description: body.description ?? null,
          coverColor: "#E82020",
          icon: body.icon,
          isPublic: body.is_public,
          createdAt: "2026-12-01T10:00:00.000Z",
          memberRole: "owner",
        },
      }),
    });
  });
  return sent;
}

async function openGroups(page: Page, path = "/es/groups") {
  await open(page, path);
  await expect(page.locator(GROUPS)).toBeVisible();
}

const linksIn = (page: Page, list: string) =>
  page.getByRole("list", { name: list }).getByRole("link").allTextContents();

test.beforeEach(async ({ context, baseURL }) => {
  await isolateNetwork(context);
  await signIn(context, baseURL!);
});

test.describe("sin la cookie de prueba", () => {
  test.skip(process.env.SALA_GRUPOS === "1", "con SALA_GRUPOS=1 la ven todos");

  test("Grupos de hoy, sin «Sala» ni sus hojas", async ({ page }) => {
    await open(page, "/es/groups");
    await expect(page.locator(GROUPS)).toHaveCount(0);
    await expect(page.getByRole("heading", { level: 1, name: t.pageTitle })).toBeVisible();
    const salaSheets = await page.$$eval('link[rel="stylesheet"]', (links) =>
      links.map((l) => (l as HTMLLinkElement).href).filter((href) => /sala/i.test(href))
    );
    expect(salaSheets, "hojas de «Sala» en Grupos de hoy").toEqual([]);
    await expectNoBlockingViolations(page, "Grupos de hoy");
  });
});

test.describe("con la cookie de prueba", () => {
  test.beforeEach(async ({ context, baseURL }) => {
    await salaCookie(context, baseURL!);
  });

  test("un h1, las vistas con aria-current, un h2 por sección, listas con nombre y axe sin bloqueos", async ({ page }) => {
    await openGroups(page);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(t.pageTitle);
    const nav = page.getByRole("navigation", { name: t.sala.viewsNav });
    await expect(nav.getByRole("link", { name: t.myGroupsTab })).toHaveAttribute("aria-current", "page");
    await expect(nav.getByRole("link", { name: t.discoverTab })).not.toHaveAttribute("aria-current", "page");
    const h2 = (await page.locator(`${GROUPS} h2`).allTextContents()).map((s) => s.trim());
    expect(h2).toEqual([t.sala.invitationsTitle, t.myGroupsTab]);

    // El privado aún no se puede abrir: su nombre va sin enlace.
    expect(await linksIn(page, t.sala.invitationsTitle)).toEqual([]);
    const invitation = page.getByRole("list", { name: t.sala.invitationsTitle }).getByRole("listitem");
    await expect(invitation).toContainText("Club privado");
    await expect(invitation).toContainText(t.sala.invitedBy.replace("{username}", "lucia_lee"));

    // Por orden alfabético; un enlace por fila (el icono es adorno).
    expect(await linksIn(page, t.myGroupsTab)).toEqual(["Club de cine", "Club de lectura", "Club secreto"]);
    const mine = page.getByRole("list", { name: t.myGroupsTab }).getByRole("listitem");
    await expect(mine.nth(0)).toContainText(t.sala.owner);
    await expect(mine.nth(0)).toContainText("3 miembros");
    await expect(mine.nth(1)).not.toContainText(t.sala.owner);
    await expect(mine.nth(2)).toContainText(t.sala.privateNote);
    await expectNoBlockingViolations(page, "Grupos con «Sala»");
  });

  for (const width of [320, 375]) {
    test(`reflow a ${width} px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      await openGroups(page);
      await expectNoHorizontalScroll(page, width);
    });
  }

  for (const width of [375, 1440]) {
    test(`teclado a ${width} px: cada acción se alcanza y cada parada se ve`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await openGroups(page);
      const stops = await walkTab(page, 80);
      for (const name of [
        t.myGroupsTab,
        t.discoverTab,
        named(tn.acceptInvite, "Club privado"),
        named(tn.rejectInvite, "Club privado"),
        tf.createGroup,
        "Club de cine",
        "Club secreto",
      ]) {
        expect(stops.some((s) => s.name.includes(name)), `parada en «${name}»`).toBe(true);
      }
      const hidden = stops.filter((s) => !s.visible || !s.indicator);
      expect(hidden, "paradas sin foco visible").toEqual([]);
    });
  }

  test("aceptar: la invitación pasa a «Mis grupos», se anuncia y el foco va al h2 de Invitaciones", async ({ page }) => {
    const sent = await fakeInvitationApi(page);
    await openGroups(page);
    await page.getByRole("button", { name: named(tn.acceptInvite, "Club privado") }).click();
    await expect(page.getByRole("status").filter({ hasText: named(tn.inviteAcceptedNamed, "Club privado") })).toHaveCount(1);
    await expect(page.getByRole("heading", { name: t.sala.invitationsTitle })).toBeFocused();
    await expect(page.getByText(t.sala.invitationsEmpty)).toBeVisible();
    expect(await linksIn(page, t.myGroupsTab)).toEqual(["Club de cine", "Club de lectura", "Club privado", "Club secreto"]);
    expect(sent).toEqual(["PATCH"]);
    await expectNoBlockingViolations(page, "Grupos con «Sala», tras aceptar");
  });

  test("si falla responder, la fila se queda con el error y «Reintentar»", async ({ page }) => {
    await fakeInvitationApi(page, 500);
    await openGroups(page);
    const reject = page.getByRole("button", { name: named(tn.rejectInvite, "Club privado") });
    await reject.click();
    await expect(page.getByRole("alert").filter({ hasText: tn.inviteActionError })).toHaveCount(1);
    const list = page.getByRole("list", { name: t.sala.invitationsTitle });
    await expect(list.getByText(tn.inviteActionError)).toBeVisible();
    await expect(list.getByRole("button", { name: es.errors.tryAgain })).toBeVisible();
    await expect(reject).toBeFocused();
    await expectNoBlockingViolations(page, "Grupos con «Sala», error en una invitación");
  });

  test("crear grupo: diálogo con etiquetas, valida antes de enviar y lleva el foco al grupo nuevo", async ({ page }) => {
    const sent = await fakeCreateApi(page);
    await openGroups(page);
    const opener = page.locator(GROUPS).getByRole("button", { name: tf.createGroup });
    await opener.click();
    const dialog = page.getByRole("dialog", { name: t.sala.createTitle });
    await expect(dialog).toBeVisible();
    const name = dialog.getByRole("textbox", { name: tf.groupName });
    await expect(name).toBeFocused();
    await expectNoBlockingViolations(page, "Crear grupo en «Sala»");

    // B11: con una letra se dice en el campo, sin enviar.
    await name.fill("a");
    await dialog.getByRole("button", { name: tf.createGroup }).click();
    await expect(dialog.getByText(t.sala.nameTooShort)).toBeVisible();
    await expect(name).toBeFocused();
    expect(sent).toEqual([]);

    // B10: «Cancelar» con su nombre devuelve el foco al botón.
    await dialog.getByRole("button", { name: es.common.cancel }).click();
    await expect(dialog).toHaveCount(0);
    await expect(opener).toBeFocused();

    await opener.click();
    await name.fill("Club nuevo");
    await dialog.getByRole("radio", { name: new RegExp(t.private) }).check();
    await dialog.getByRole("button", { name: tf.createGroup }).click();
    await expect(dialog).toHaveCount(0);
    expect(sent).toEqual([{ name: "Club nuevo", is_public: false, icon: null }]);
    await expect(page.getByRole("status").filter({ hasText: t.sala.created.replace("{name}", "Club nuevo") })).toHaveCount(1);
    expect(await linksIn(page, t.myGroupsTab)).toEqual(["Club de cine", "Club de lectura", "Club nuevo", "Club secreto"]);
    await expect(page.getByRole("list", { name: t.myGroupsTab }).getByRole("link", { name: "Club nuevo" })).toBeFocused();
  });

  test("Descubrir: la vista en la URL, marcada, con su búsqueda (G2: sala-grupos-descubrir)", async ({ page }) => {
    await openGroups(page, "/es/groups?ver=descubrir");
    const nav = page.getByRole("navigation", { name: t.sala.viewsNav });
    await expect(nav.getByRole("link", { name: t.discoverTab })).toHaveAttribute("aria-current", "page");
    await expect(page.getByRole("heading", { level: 2, name: t.sala.discoverTitle })).toBeAttached();
    await expect(page.getByRole("list", { name: t.myGroupsTab })).toHaveCount(0);
    // Un clic que llega mientras React hidrata se puede perder (CI de #392):
    // se repite hasta que la navegación arranca, como `send()` en el chat.
    await expect(async () => {
      await nav.getByRole("link", { name: t.myGroupsTab }).click();
      await expect(page).toHaveURL(/\/es\/groups$/, { timeout: 3_000 });
    }).toPass({ timeout: 20_000 });
    await expect(page.getByRole("list", { name: t.myGroupsTab })).toBeVisible();
  });
});
