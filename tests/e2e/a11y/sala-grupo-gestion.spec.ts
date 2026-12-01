/**
 * Gestión de un grupo con «Sala» (fase 8.5 G6): «Editar grupo» en un
 * `SalaDialog` con el formulario relleno (la cabecera cambia y el foco vuelve
 * al botón), «Eliminar grupo» con `SalaConfirmDialog` que nombra el grupo (a
 * /groups con aviso) y «Vetados» con «Permitir volver a @x» (el foco a la
 * siguiente fila). Solo el dueño. La red arranca con `SALA_GRUPOS=prueba`
 * (`env.cjs`) y este spec entra con la cookie de prueba.
 *
 * Datos del simulado: «Club de cine» es del usuario, con `pau_pide` y
 * `nora_pide` vetadas; «Club de lectura» es de `lucia_lee` (el usuario es
 * miembro). Editar, eliminar y quitar vetos cambian el simulado de verdad:
 * cada test que escribe lo deja como estaba (`/__test/reset`).
 */
import { test, expect, type BrowserContext, type Page } from "@playwright/test";
import { expectNoBlockingViolations, expectNoHorizontalScroll, isolateNetwork, open, signIn, walkTab } from "./helpers";
import es from "../../../messages/es.json";
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { GROUP_ID, MEMBER_GROUP_ID } = require("./fixtures.cjs");
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { SUPABASE_URL } = require("./env.cjs");

const t = es.groups;
const BANS = "[data-sala-group-bans]";
const named = (template: string, values: Record<string, string>) =>
  Object.entries(values).reduce((s, [k, v]) => s.replace(`{${k}}`, v), template);
const reset = async () => expect((await fetch(`${SUPABASE_URL}/__test/reset`, { method: "POST" })).status).toBe(204);

async function salaCookie(context: BrowserContext, baseURL: string) {
  await context.addCookies([
    { name: "kultura_sala_prueba", value: "1", domain: new URL(baseURL).hostname, path: "/", httpOnly: true, sameSite: "Lax" },
  ]);
}

async function openGroup(page: Page, id: string) {
  await open(page, `/es/groups/${id}`);
  await expect(page.locator("[data-sala-group]")).toBeVisible();
}

const editButton = (page: Page) => page.getByRole("button", { name: t.sala.editGroup, exact: true });
const deleteButton = (page: Page) => page.getByRole("button", { name: t.sala.deleteGroup, exact: true });
const bans = (page: Page) => page.locator(BANS);
const unban = (page: Page, u: string) => bans(page).getByRole("button", { name: named(t.sala.unbanNamed, { username: `@${u}` }) });

test.beforeEach(async ({ context }) => {
  await isolateNetwork(context);
});

test.describe("sin la cookie de prueba", () => {
  test.skip(process.env.SALA_GRUPOS === "1", "con la bandera encendida para todos no hay vista de antes");

  test("el dueño no tiene editar, eliminar ni «Vetados»", async ({ page, context, baseURL }) => {
    await signIn(context, baseURL!);
    await open(page, `/es/groups/${GROUP_ID}`);
    await expect(page.getByRole("heading", { level: 1, name: "Club de cine" })).toBeVisible();
    await expect(editButton(page)).toHaveCount(0);
    await expect(deleteButton(page)).toHaveCount(0);
    await expect(bans(page)).toHaveCount(0);
  });
});

test.describe("con «Sala»", () => {
  test.beforeEach(async ({ context, baseURL }) => {
    await signIn(context, baseURL!);
    await salaCookie(context, baseURL!);
  });

  test("quien no es el dueño no ve editar, eliminar ni «Vetados»", async ({ page }) => {
    await openGroup(page, MEMBER_GROUP_ID);
    await expect(editButton(page)).toHaveCount(0);
    await expect(deleteButton(page)).toHaveCount(0);
    await expect(bans(page)).toHaveCount(0);
  });

  test("editar: formulario relleno, axe, la cabecera cambia, se anuncia y el foco vuelve al botón", async ({ page }) => {
    await reset();
    try {
      await openGroup(page, GROUP_ID);
      await expect(editButton(page)).toHaveAttribute("aria-haspopup", "dialog");
      await editButton(page).click();
      const dialog = page.getByRole("dialog", { name: t.sala.editGroup });
      const name = dialog.getByRole("textbox", { name: new RegExp(es.friends.groupName) });
      await expect(name).toHaveValue("Club de cine");
      await expect(name).toBeFocused();
      await expectNoBlockingViolations(page, "Editar grupo");

      // Vacío: lo dice el campo y el foco vuelve a él.
      await name.fill("");
      await dialog.getByRole("button", { name: t.sala.save }).click();
      await expect(dialog).toContainText(t.sala.nameRequired);
      await expect(name).toBeFocused();

      await name.fill("Club de cine clásico");
      await dialog.getByRole("textbox", { name: new RegExp(es.friends.groupDescription) }).fill("Una película al mes");
      await dialog.getByRole("radio", { name: new RegExp(t.private) }).check();
      await dialog.getByRole("button", { name: t.sala.save }).click();
      await expect(dialog).toHaveCount(0);
      await expect(page.getByRole("heading", { level: 1 })).toHaveText("Club de cine clásico");
      await expect(page.locator("[data-sala-group-facts]")).toContainText(t.sala.privateGroup);
      await expect(page.locator("[data-sala-group-description]")).toHaveText("Una película al mes");
      await expect(page.locator("[data-sala-group-manage-status]")).toHaveText(t.sala.saved);
      await expect(editButton(page)).toBeFocused();

      // Guardado de verdad: al volver a entrar sigue así, y la pestaña lo dice.
      await openGroup(page, GROUP_ID);
      await expect(page.getByRole("heading", { level: 1 })).toHaveText("Club de cine clásico");
      await expect(page).toHaveTitle(/Club de cine clásico/);
    } finally {
      await reset();
    }
  });

  test("eliminar: la confirmación nombra el grupo, axe, Cancelar devuelve el foco; al eliminar, a /groups con aviso", async ({ page }) => {
    await reset();
    try {
      await openGroup(page, GROUP_ID);
      await expect(deleteButton(page)).toHaveAttribute("aria-haspopup", "dialog");
      await deleteButton(page).click();
      const dialog = page.getByRole("alertdialog");
      await expect(dialog).toContainText(named(t.sala.deleteConfirmTitle, { name: "Club de cine" }));
      await expect(dialog).toContainText(t.sala.deleteConfirmBody);
      await expectNoBlockingViolations(page, "Eliminar grupo");
      await dialog.getByRole("button", { name: es.common.cancel }).click();
      await expect(dialog).toHaveCount(0);
      await expect(deleteButton(page)).toBeFocused();

      await deleteButton(page).click();
      await page.getByRole("alertdialog").getByRole("button", { name: t.sala.deleteGroup }).click();
      await page.waitForURL(/\/es\/groups$/);
      await expect(page.getByText(named(t.sala.deletedNamed, { name: "Club de cine" }))).toBeVisible();
      await expect(page.getByRole("link", { name: "Club de cine", exact: true })).toHaveCount(0);
      await expect(page.getByRole("link", { name: "Club de lectura" })).toBeVisible();
    } finally {
      await reset();
    }
  });

  test("«Vetados»: `h2` con el número, la explicación, @nombre como enlace; permitir volver lleva el foco a la siguiente y lo anuncia", async ({ page }) => {
    await reset();
    try {
      await openGroup(page, GROUP_ID);
      await expect(bans(page).getByRole("heading", { level: 2 })).toHaveText(`${t.sala.bansTitle} 2`);
      await expect(bans(page)).toContainText(t.sala.bansHint);
      await expect(bans(page).locator("[data-sala-ban]")).toHaveCount(2);
      await expect(bans(page).getByRole("link", { name: "@pau_pide" })).toBeVisible();
      await expect(bans(page).getByRole("link", { name: "@nora_pide" })).toBeVisible();
      await expectNoBlockingViolations(page, "Vetados");

      await unban(page, "pau_pide").click();
      await expect(bans(page).locator("[data-sala-ban]")).toHaveCount(1);
      await expect(unban(page, "nora_pide")).toBeFocused();
      await expect(bans(page).locator("[data-sala-bans-status]")).toHaveText(named(t.sala.unbannedNamed, { username: "@pau_pide" }));

      await unban(page, "nora_pide").click();
      await expect(bans(page).getByRole("heading", { level: 2 })).toBeFocused();
      await expect(bans(page)).toContainText(t.sala.bansEmpty);
      await expectNoBlockingViolations(page, "Vetados vacío");

      // De verdad: al volver a entrar ya no están.
      await openGroup(page, GROUP_ID);
      await expect(bans(page)).toContainText(t.sala.bansEmpty);
    } finally {
      await reset();
    }
  });

  test("reflow a 320 px", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 800 });
    await openGroup(page, GROUP_ID);
    await expectNoHorizontalScroll(page, 320);
    await editButton(page).click();
    await expect(page.getByRole("dialog", { name: t.sala.editGroup })).toBeVisible();
    await expectNoHorizontalScroll(page, 320);
  });

  for (const width of [375, 1440]) {
    test(`teclado a ${width} px: editar, eliminar y «Permitir volver» se alcanzan y cada parada se ve`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await openGroup(page, GROUP_ID);
      const stops = await walkTab(page, 80);
      for (const name of [t.sala.editGroup, t.sala.deleteGroup, named(t.sala.unbanNamed, { username: "@nora_pide" })]) {
        expect(stops.some((s) => s.name.includes(name)), `parada en «${name}»`).toBe(true);
      }
      const hidden = stops.filter((s) => !s.visible || !s.indicator);
      expect(hidden, "paradas sin foco visible").toEqual([]);
    });
  }
});
