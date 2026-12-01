/**
 * El detalle de un grupo con «Sala» (fase 8.5 G3): la cabecera (franja con el
 * color del grupo, `h1` con el nombre entero, «Grupo privado» y el número real
 * de miembros), la pestaña con el nombre (B16), «Unirse» / «Salir del grupo»
 * con `SalaConfirmDialog`, «Invitar amigos» en un `SalaDialog` (foco a la
 * siguiente fila o al título, B12; errores por fila) y «Denunciar grupo».
 * La red arranca con `SALA_GRUPOS=prueba` (`env.cjs`) y este spec entra con
 * la cookie de prueba.
 *
 * Datos del simulado: «Club de cine» (del usuario, 3 miembros), «Club de
 * lectura» (público, de `lucia_lee`, 4 miembros, el usuario es miembro),
 * «Club de series» (público, 1 miembro, no lo es) y «Club secreto» (privado,
 * 27 miembros, lo es). Unirse, salir e invitar se contestan aquí.
 */
import { test, expect, type BrowserContext, type Page } from "@playwright/test";
import { expectNoBlockingViolations, expectNoHorizontalScroll, isolateNetwork, open, signIn, walkTab } from "./helpers";
import es from "../../../messages/es.json";
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { GROUP_ID, MEMBER_GROUP_ID, OPEN_GROUP_ID, SECRET_GROUP_ID } = require("./fixtures.cjs");
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { SUPABASE_URL } = require("./env.cjs");

const DETAIL = "[data-sala-group]";
const t = es.groups;
const named = (template: string, values: Record<string, string>) =>
  Object.entries(values).reduce((s, [k, v]) => s.replace(`{${k}}`, v), template);

async function salaCookie(context: BrowserContext, baseURL: string) {
  await context.addCookies([
    { name: "kultura_sala_prueba", value: "1", domain: new URL(baseURL).hostname, path: "/", httpOnly: true, sameSite: "Lax" },
  ]);
}

async function openGroup(page: Page, id: string) {
  await open(page, `/es/groups/${id}`);
  await expect(page.locator(DETAIL)).toBeVisible();
}

const facts = (page: Page) => page.locator("[data-sala-group-facts]");

/** Contesta `POST /join` y guarda los cuerpos. */
async function fakeJoin(page: Page, id: string, status: number, joined: boolean) {
  const sent: unknown[] = [];
  await page.route(`**/api/groups/${id}/join`, async (route) => {
    sent.push(route.request().postDataJSON());
    await route.fulfill({ status, contentType: "application/json", body: JSON.stringify({ data: { joined } }) });
  });
  return sent;
}

const FRIENDS = [
  { id: "00000000-0000-4000-8000-0000000000f1", username: "ana_amiga", avatarColor: "#E82020", avatarInitials: "AA" },
  { id: "00000000-0000-4000-8000-0000000000f2", username: "bea_amiga", avatarColor: "#2060E8", avatarInitials: "BA" },
  { id: "00000000-0000-4000-8000-0000000000f3", username: "carla_amiga", avatarColor: "#20A060", avatarInitials: "CA" },
];

/** Amigos para invitar y la respuesta a cada invitación (por id: 201 o un error). */
async function fakeInvitations(page: Page, errors: Record<string, string> = {}) {
  const sent: string[] = [];
  await page.route(`**/api/groups/${GROUP_ID}/invitations`, async (route) => {
    if (route.request().method() === "GET") {
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ data: FRIENDS }) });
    }
    const { inviteeId } = route.request().postDataJSON() as { inviteeId: string };
    sent.push(inviteeId);
    const error = errors[inviteeId];
    await route.fulfill({
      status: error ? 409 : 201,
      contentType: "application/json",
      body: JSON.stringify(error ? { error: { code: "conflict", message: error } } : { data: { id: "i1" } }),
    });
  });
  return sent;
}

test.beforeEach(async ({ context, baseURL }) => {
  await isolateNetwork(context);
  await signIn(context, baseURL!);
});

test.describe("sin la cookie de prueba", () => {
  test.skip(process.env.SALA_GRUPOS === "1", "con SALA_GRUPOS=1 la ven todos");

  test("el detalle de hoy, sin «Sala» ni sus hojas, y la pestaña dice «Grupo»", async ({ page }) => {
    await open(page, `/es/groups/${MEMBER_GROUP_ID}`);
    await expect(page.locator(DETAIL)).toHaveCount(0);
    await expect(page.getByRole("heading", { level: 1, name: "Club de lectura" })).toBeVisible();
    await expect(page).toHaveTitle(new RegExp(`^${t.title}\\b`));
    const salaSheets = await page.$$eval('link[rel="stylesheet"]', (links) =>
      links.map((l) => (l as HTMLLinkElement).href).filter((href) => /sala/i.test(href))
    );
    expect(salaSheets, "hojas de «Sala» en el detalle de hoy").toEqual([]);
    await expectNoBlockingViolations(page, "Detalle de grupo de hoy");
  });
});

test.describe("con la cookie de prueba", () => {
  test.beforeEach(async ({ context, baseURL }) => {
    await salaCookie(context, baseURL!);
  });

  test("miembro de un público: h1 entero, número real, pestaña con el nombre, acciones y axe", async ({ page }) => {
    await openGroup(page, MEMBER_GROUP_ID);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Club de lectura");
    await expect(page).toHaveTitle(/Club de lectura/);
    await expect(facts(page)).toHaveText("4 miembros");
    await expect(page.locator("[data-sala-group-description]")).toHaveText("Leemos juntos");
    await expect(page.getByRole("button", { name: t.leaveGroup, exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: es.report.triggerGroup })).toBeVisible();
    await expect(page.getByRole("button", { name: t.inviteFriends })).toHaveCount(0);
    await expectNoBlockingViolations(page, "Detalle de grupo con «Sala»");
  });

  test("privado: «Grupo privado» en texto con el número", async ({ page }) => {
    await openGroup(page, SECRET_GROUP_ID);
    await expect(facts(page)).toHaveText(`${t.sala.privateGroup} · , 27 miembros`);
    await expect(facts(page)).toContainText(t.sala.privateGroup);
  });

  test("«Unirse» en un público: manda action=join y lo anuncia", async ({ page }) => {
    const sent = await fakeJoin(page, OPEN_GROUP_ID, 201, true);
    await openGroup(page, OPEN_GROUP_ID);
    await expect(facts(page)).toHaveText("1 miembro");
    await page.getByRole("button", { name: t.joinGroup, exact: true }).click();
    await expect(page.getByRole("status").filter({ hasText: named(t.joinedNamed, { name: "Club de series" }) })).toHaveCount(1);
    expect(sent).toEqual([{ action: "join" }]);
  });

  test("salir de un público: confirmación con el foco en Cancelar, axe, y al salir se anuncia", async ({ page }) => {
    const sent = await fakeJoin(page, MEMBER_GROUP_ID, 200, false);
    await openGroup(page, MEMBER_GROUP_ID);
    await page.getByRole("button", { name: t.leaveGroup, exact: true }).click();
    const dialog = page.getByRole("alertdialog", { name: named(t.leaveConfirmTitle, { name: "Club de lectura" }) });
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText(t.leaveConfirmBodyPublic);
    await expect(dialog.getByRole("button", { name: t.leaveCancel })).toBeFocused();
    await expectNoBlockingViolations(page, "Confirmar salir del grupo");
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    await expect(page.getByRole("button", { name: t.leaveGroup, exact: true })).toBeFocused();
    expect(sent).toEqual([]);

    await page.getByRole("button", { name: t.leaveGroup, exact: true }).click();
    await dialog.getByRole("button", { name: t.leaveGroup }).click();
    await expect(dialog).toHaveCount(0);
    await expect(page.getByRole("status").filter({ hasText: named(t.leftNamed, { name: "Club de lectura" }) })).toHaveCount(1);
    expect(sent).toEqual([{ action: "leave" }]);
  });

  test("salir de un privado: avisa de la invitación", async ({ page }) => {
    await openGroup(page, SECRET_GROUP_ID);
    await page.getByRole("button", { name: t.leaveGroup, exact: true }).click();
    await expect(page.getByRole("alertdialog")).toContainText(t.leaveConfirmBodyPrivate);
  });

  test("salir de un privado de verdad: vuelve a /groups, lo dice y ya no lo lista", async ({ page }) => {
    // Sin simular la API: la ruta borra la fila en el simulado. Se entra desde
    // /groups con navegación de cliente, para que el router tenga /groups en
    // memoria al volver.
    const reset = async () => expect((await fetch(`${SUPABASE_URL}/__test/reset`, { method: "POST" })).status).toBe(204);
    await reset();
    try {
      await open(page, "/es/groups");
      await page.getByRole("link", { name: "Club secreto" }).click();
      await page.waitForURL(new RegExp(`/groups/${SECRET_GROUP_ID}`));
      await page.getByRole("button", { name: t.leaveGroup, exact: true }).click();
      await page.getByRole("alertdialog").getByRole("button", { name: t.leaveGroup }).click();

      await page.waitForURL(/\/es\/groups$/);
      await expect(page.getByText(named(t.leftNamed, { name: "Club secreto" }))).toBeVisible();
      await expect(page.getByRole("link", { name: "Club secreto" })).toHaveCount(0);
      await expect(page.getByRole("link", { name: "Club de lectura" })).toBeVisible();
    } finally {
      await reset();
    }
  });

  test("invitar amigos (dueño): «Invitar a @x», foco a la siguiente fila o al título, errores por fila y axe", async ({ page }) => {
    const sent = await fakeInvitations(page, { [FRIENDS[2].id]: "already_member" });
    await openGroup(page, GROUP_ID);
    await expect(page.getByRole("button", { name: t.leaveGroup, exact: true })).toHaveCount(0);
    await expect(page.getByRole("button", { name: es.report.triggerGroup })).toHaveCount(0);
    await page.getByRole("button", { name: t.inviteFriends }).click();
    const dialog = page.getByRole("dialog", { name: t.inviteFriends });
    const invite = (u: string) => dialog.getByRole("button", { name: named(t.sala.inviteNamed, { username: u }) });
    await expect(invite("ana_amiga")).toBeVisible();
    await expectNoBlockingViolations(page, "Invitar amigos");

    await invite("ana_amiga").click();
    await expect(invite("ana_amiga")).toHaveCount(0);
    await expect(invite("bea_amiga")).toBeFocused();
    await expect(dialog.getByRole("status").filter({ hasText: named(t.sala.invitedNamed, { username: "ana_amiga" }) })).toHaveCount(1);

    // carla ya es miembro: el motivo se queda en su fila y el foco no se mueve.
    await invite("carla_amiga").focus();
    await page.keyboard.press("Enter");
    await expect(dialog).toContainText(named(t.sala.inviteAlreadyMember, { username: "carla_amiga" }));
    await expect(invite("carla_amiga")).toBeFocused();
    await expectNoBlockingViolations(page, "Invitar amigos con un error");

    await invite("bea_amiga").click();
    await expect(invite("carla_amiga")).toBeFocused();
    expect(sent).toEqual([FRIENDS[0].id, FRIENDS[2].id, FRIENDS[1].id]);
  });

  test("invitar al último: el foco va al título del diálogo y dice que no quedan", async ({ page }) => {
    await page.route(`**/api/groups/${GROUP_ID}/invitations`, (route) =>
      route.fulfill({
        status: route.request().method() === "GET" ? 200 : 201,
        contentType: "application/json",
        body: JSON.stringify({ data: route.request().method() === "GET" ? [FRIENDS[0]] : { id: "i1" } }),
      })
    );
    await openGroup(page, GROUP_ID);
    await page.getByRole("button", { name: t.inviteFriends }).click();
    const dialog = page.getByRole("dialog", { name: t.inviteFriends });
    await dialog.getByRole("button", { name: named(t.sala.inviteNamed, { username: "ana_amiga" }) }).click();
    await expect(dialog.getByRole("heading", { name: t.inviteFriends })).toBeFocused();
    await expect(dialog).toContainText(t.sala.inviteNoneLeft);
  });

  for (const width of [320, 375]) {
    test(`reflow a ${width} px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      await openGroup(page, MEMBER_GROUP_ID);
      await expectNoHorizontalScroll(page, width);
    });
  }

  for (const width of [375, 1440]) {
    test(`teclado a ${width} px: las acciones se alcanzan y cada parada se ve`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await openGroup(page, MEMBER_GROUP_ID);
      const stops = await walkTab(page, 60);
      for (const name of [t.leaveGroup, es.report.triggerGroup]) {
        expect(stops.some((s) => s.name.includes(name)), `parada en «${name}»`).toBe(true);
      }
      const hidden = stops.filter((s) => !s.visible || !s.indicator);
      expect(hidden, "paradas sin foco visible").toEqual([]);
    });
  }
});
