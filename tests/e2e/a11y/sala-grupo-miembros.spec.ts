/**
 * «Miembros» de un grupo con «Sala» (fase 8.5 G5): `h2` «Miembros» con el
 * número aparte (B6), `ul` de personas con @nombre como único enlace y
 * «Propietario» en texto (B18), los 20 primeros y «Ver todos» con el foco al
 * primero nuevo, «Expulsar a @x» con `SalaConfirmDialog` y el foco al `h2`
 * (B12), y a quien no es miembro solo el número (Q5). La red arranca con
 * `SALA_GRUPOS=prueba` (`env.cjs`) y este spec entra con la cookie de prueba.
 *
 * Datos del simulado: «Club de lectura» (de `lucia_lee`, 4 miembros; el
 * usuario es miembro y no ve a `bruno_bloqueado` ni a `olga_bloquea`, G0d),
 * «Club de cine» (del usuario, 3: él los ve y puede expulsar), «Club de
 * series» (1, el usuario no es miembro) y «Club secreto» (27: `lucia_lee`, el
 * usuario y `socio_01`…`socio_25`).
 */
import { test, expect, type BrowserContext, type Page } from "@playwright/test";
import { expectNoBlockingViolations, expectNoHorizontalScroll, isolateNetwork, open, signIn, walkTab } from "./helpers";
import es from "../../../messages/es.json";
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { GROUP_ID, MEMBER_GROUP_ID, OPEN_GROUP_ID, SECRET_GROUP_ID } = require("./fixtures.cjs");
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { SUPABASE_URL } = require("./env.cjs");

const MEMBERS = "[data-sala-group-members]";
const t = es.groups;
const tm = es.moderation;
const BRUNO = "00000000-0000-4000-8000-000000000007";
const named = (template: string, values: Record<string, string>) =>
  Object.entries(values).reduce((s, [k, v]) => s.replace(`{${k}}`, v), template);

async function salaCookie(context: BrowserContext, baseURL: string) {
  await context.addCookies([
    { name: "kultura_sala_prueba", value: "1", domain: new URL(baseURL).hostname, path: "/", httpOnly: true, sameSite: "Lax" },
  ]);
}

const section = (page: Page) => page.locator(MEMBERS);
const rows = (page: Page) => section(page).locator("[data-sala-member]");

async function openMembers(page: Page, id: string) {
  await open(page, `/es/groups/${id}`);
  await expect(section(page)).toBeVisible();
}

test.beforeEach(async ({ context }) => {
  await isolateNetwork(context);
});

test.describe("sin la cookie de prueba", () => {
  test.skip(process.env.SALA_GRUPOS === "1", "con la bandera encendida para todos no hay vista de antes");

  test("«Miembros» de siempre", async ({ page, context, baseURL }) => {
    await signIn(context, baseURL!);
    await open(page, `/es/groups/${MEMBER_GROUP_ID}`);
    await expect(section(page)).toHaveCount(0);
    await expect(page.locator("main").getByRole("heading", { level: 2, name: t.members })).toBeVisible();
  });
});

test.describe("con «Sala»", () => {
  test.beforeEach(async ({ context, baseURL }) => {
    await signIn(context, baseURL!);
    await salaCookie(context, baseURL!);
  });

  test("como miembro: `h2` con el número, lista de personas, «Propietario» y sin bloqueados", async ({ page }) => {
    await openMembers(page, MEMBER_GROUP_ID);
    const h2 = section(page).getByRole("heading", { level: 2 });
    await expect(h2).toHaveText(`${t.members} 4`);
    await expect(section(page).locator("[data-sala-members-count]")).toHaveText("4");
    const list = section(page).getByRole("list", { name: `${t.members} 4` });
    await expect(list).toBeVisible();
    await expect(rows(page)).toHaveCount(2);
    const owner = rows(page).filter({ has: page.getByRole("link", { name: "@lucia_lee" }) });
    await expect(owner).toContainText(t.sala.owner);
    await expect(owner.getByRole("link")).toHaveCount(1);
    await expect(rows(page).filter({ has: page.getByRole("link", { name: "@a11y_tester" }) })).toHaveCount(1);
    for (const name of ["bruno_bloqueado", "olga_bloquea"]) await expect(section(page).getByText(name)).toHaveCount(0);
    await expect(section(page).getByRole("button")).toHaveCount(0);
    await expectNoBlockingViolations(page, "Miembros con «Sala»");
  });

  test("quien no es miembro solo ve el número (Q5)", async ({ page }) => {
    await openMembers(page, OPEN_GROUP_ID);
    await expect(section(page).getByRole("heading", { level: 2 })).toHaveText(`${t.members} 1`);
    await expect(section(page)).toContainText(t.sala.membersHidden);
    await expect(section(page).getByRole("list")).toHaveCount(0);
    await expect(section(page).getByRole("link")).toHaveCount(0);
    await expectNoBlockingViolations(page, "Miembros sin ser miembro");
  });

  test("«Ver todos»: de 20 a 27, el foco al primero nuevo y lo anuncia", async ({ page }) => {
    await openMembers(page, SECRET_GROUP_ID);
    await expect(section(page).getByRole("heading", { level: 2 })).toHaveText(`${t.members} 27`);
    await expect(rows(page)).toHaveCount(20);
    const all = section(page).getByRole("button", { name: t.sala.membersAll });
    await expectNoBlockingViolations(page, "Miembros con «Ver todos»");
    await all.click();
    await expect(rows(page)).toHaveCount(27);
    await expect(section(page).getByRole("link", { name: "@socio_19" })).toBeFocused();
    await expect(section(page).getByRole("status")).toHaveText("7 miembros más.");
    await expect(all).toHaveCount(0);
    // El foco desplaza la página y, a 390 px, una barra fija tapa a medias una
    // fila (falso positivo de target-size): axe con la ventana alta.
    const size = page.viewportSize()!;
    await page.setViewportSize({ width: size.width, height: 4000 });
    await expectNoBlockingViolations(page, "Miembros, todos");
  });

  test("el dueño: «Expulsar a @x» (no a sí mismo); Escape y Cancelar devuelven el foco", async ({ page }) => {
    await openMembers(page, GROUP_ID);
    await expect(rows(page)).toHaveCount(3);
    await expect(section(page).getByRole("button", { name: /Expulsar/ })).toHaveCount(2);
    const expel = section(page).getByRole("button", { name: named(tm.removeMemberNamed, { username: "@bruno_bloqueado" }) });
    await expect(expel).toHaveAttribute("aria-haspopup", "dialog");
    await expel.click();
    const dialog = page.getByRole("alertdialog");
    await expect(dialog).toContainText(named(tm.removeMemberConfirmTitle, { username: "@bruno_bloqueado" }));
    await expect(dialog).toContainText(tm.removeMemberConfirmBody);
    await expectNoBlockingViolations(page, "Expulsar con «Sala»");
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    await expect(expel).toBeFocused();
    await expel.click();
    await dialog.getByRole("button", { name: tm.cancel }).click();
    await expect(dialog).toHaveCount(0);
    await expect(expel).toBeFocused();
  });

  test("el dueño expulsa: la fila se va, el número baja, el foco al `h2` y se anuncia", async ({ page }) => {
    // La ruta veta por disparador (que el simulado no tiene): aquí se borra
    // la fila del simulado a mano y se contesta como la API.
    const reset = async () => expect((await fetch(`${SUPABASE_URL}/__test/reset`, { method: "POST" })).status).toBe(204);
    await reset();
    await page.route(`**/api/groups/${GROUP_ID}/members/${BRUNO}`, async (route) => {
      if (route.request().method() !== "DELETE") return route.continue();
      await fetch(`${SUPABASE_URL}/rest/v1/group_members?group_id=eq.${GROUP_ID}&user_id=eq.${BRUNO}`, { method: "DELETE" });
      await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ data: null }) });
    });
    try {
      await openMembers(page, GROUP_ID);
      await section(page).getByRole("button", { name: named(tm.removeMemberNamed, { username: "@bruno_bloqueado" }) }).click();
      await page.getByRole("alertdialog").getByRole("button", { name: tm.removeMember }).click();
      await expect(page.getByRole("alertdialog")).toHaveCount(0);
      await expect(rows(page)).toHaveCount(2);
      await expect(section(page).getByRole("link", { name: "@bruno_bloqueado" })).toHaveCount(0);
      const h2 = section(page).getByRole("heading", { level: 2 });
      await expect(h2).toHaveText(`${t.members} 2`);
      await expect(h2).toBeFocused();
      await expect(section(page).getByRole("status")).toHaveText(named(tm.memberRemoved, { username: "@bruno_bloqueado" }));
      await expectNoBlockingViolations(page, "Tras expulsar");
    } finally {
      await reset();
    }
  });

  test("reflow a 320 px", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 800 });
    await openMembers(page, GROUP_ID);
    await expectNoHorizontalScroll(page, 320);
    await openMembers(page, SECRET_GROUP_ID);
    await expectNoHorizontalScroll(page, 320);
  });

  for (const width of [375, 1440]) {
    test(`teclado a ${width} px: los enlaces y «Expulsar» se alcanzan y cada parada se ve`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await openMembers(page, GROUP_ID);
      const stops = await walkTab(page, 80);
      for (const name of ["@olga_bloquea", named(tm.removeMemberNamed, { username: "@olga_bloquea" })]) {
        expect(stops.some((s) => s.name.includes(name)), `parada en «${name}»`).toBe(true);
      }
      const hidden = stops.filter((s) => !s.visible || !s.indicator);
      expect(hidden, "paradas sin foco visible").toEqual([]);
    });
  }
});
