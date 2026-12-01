/**
 * El muro de un grupo con «Sala» (fase 8.5 G4): `h2` «Publicaciones», campo
 * con etiqueta visible y contador, «Publicar» que conserva el texto mientras
 * carga, publicaciones en un `ol` de `article` (autor enlazado, `time`),
 * borrar con `SalaConfirmDialog` y el foco a la siguiente (B12), «Ver
 * anteriores» con cursor (B14). El tiempo real (B13) lo cubren las unitarias:
 * el simulado no tiene Realtime. La red arranca con `SALA_GRUPOS=prueba`
 * (`env.cjs`) y este spec entra con la cookie de prueba.
 *
 * Datos del simulado: «Club de lectura» (el usuario es miembro) con una
 * publicación de `lucia_lee` (las de `bruno_bloqueado` y `olga_bloquea` no
 * se ven, G0d) y «Club secreto» con 55 de `lucia_lee`: llegan 50 y «Ver
 * anteriores» trae 5. Publicar y borrar se contestan aquí.
 */
import { test, expect, type BrowserContext, type Page } from "@playwright/test";
import { expectNoBlockingViolations, expectNoHorizontalScroll, isolateNetwork, open, signIn, walkTab } from "./helpers";
import es from "../../../messages/es.json";
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { MEMBER_GROUP_ID, SECRET_GROUP_ID, USER_ID } = require("./fixtures.cjs");

const WALL = "[data-sala-group-wall]";
const t = es.groups;
const tm = es.moderation;
const MY_POST = "00000000-0000-4000-8000-00000000e401";

async function salaCookie(context: BrowserContext, baseURL: string) {
  await context.addCookies([
    { name: "kultura_sala_prueba", value: "1", domain: new URL(baseURL).hostname, path: "/", httpOnly: true, sameSite: "Lax" },
  ]);
}

const wall = (page: Page) => page.locator(WALL);
const posts = (page: Page) => wall(page).locator("article");

/** Contesta publicar (con el id), pedirla y borrarla; guarda lo que se envía. */
async function fakeMyPost(page: Page, groupId: string) {
  const sent: { method: string; body?: unknown }[] = [];
  await page.route(`**/api/groups/${groupId}/posts`, async (route) => {
    if (route.request().method() !== "POST") return route.continue();
    sent.push({ method: "POST", body: route.request().postDataJSON() });
    await route.fulfill({ status: 201, contentType: "application/json", body: JSON.stringify({ data: { id: MY_POST } }) });
  });
  await page.route(`**/api/groups/${groupId}/posts/${MY_POST}`, async (route) => {
    const method = route.request().method();
    sent.push({ method });
    if (method === "DELETE") {
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ data: null }) });
    }
    const body = (sent.find((s) => s.method === "POST")?.body ?? { content: "" }) as { content: string };
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        data: {
          id: MY_POST,
          content: body.content.trim(),
          created_at: new Date().toISOString(),
          user_id: USER_ID,
          users: { username: "a11y_tester", avatar_color: "#3B82F6", avatar_initials: "AT" },
        },
      }),
    });
  });
  return sent;
}

async function openWall(page: Page, id: string) {
  await open(page, `/es/groups/${id}`);
  await expect(wall(page)).toBeVisible();
}

test.beforeEach(async ({ context, baseURL }) => {
  await isolateNetwork(context);
  await signIn(context, baseURL!);
});

test.describe("sin la cookie de prueba", () => {
  test.skip(process.env.SALA_GRUPOS === "1", "con SALA_GRUPOS=1 la ven todos");

  test("el muro de hoy, sin «Sala»", async ({ page }) => {
    await open(page, `/es/groups/${MEMBER_GROUP_ID}`);
    await expect(wall(page)).toHaveCount(0);
    await expect(page.getByRole("textbox", { name: t.postPlaceholder })).toBeVisible();
    await expect(page.getByText("Este mes, Rayuela.")).toBeVisible();
  });
});

test.describe("con la cookie de prueba", () => {
  test.beforeEach(async ({ context, baseURL }) => {
    await salaCookie(context, baseURL!);
  });

  test("`h2`, campo con etiqueta y contador, `article` con autor y fecha, y axe", async ({ page }) => {
    await openWall(page, MEMBER_GROUP_ID);
    await expect(wall(page).getByRole("heading", { level: 2, name: t.sala.wallTitle })).toBeVisible();
    const field = page.getByRole("textbox", { name: t.sala.postLabel });
    await expect(field).toBeVisible();
    await expect(field).toHaveAttribute("maxlength", "1000");
    const list = wall(page).getByRole("list", { name: t.sala.wallTitle });
    await expect(list.locator("article")).toHaveCount(1);
    const first = posts(page).first();
    await expect(first).toContainText("Este mes, Rayuela.");
    await expect(first.getByRole("link", { name: "@lucia_lee" })).toHaveAttribute("href", "/es/profile/lucia_lee");
    await expect(first.locator("time")).toHaveAttribute("datetime", /^\d{4}-\d{2}-\d{2}T/);
    await expect(first.getByRole("button", { name: /^Denunciar/ })).toBeVisible();
    await expect(first.getByRole("button", { name: tm.delete })).toHaveCount(0);
    await expect(wall(page).getByRole("button", { name: t.sala.olderPosts })).toHaveCount(0);
    await expectNoBlockingViolations(page, "Muro del grupo con «Sala»");
  });

  test("publicar vacío: el campo dice por qué y se queda con el foco", async ({ page }) => {
    const sent = await fakeMyPost(page, MEMBER_GROUP_ID);
    await openWall(page, MEMBER_GROUP_ID);
    await page.getByRole("button", { name: t.publish }).click();
    const field = page.getByRole("textbox", { name: t.sala.postLabel });
    await expect(field).toHaveAttribute("aria-invalid", "true");
    await expect(field).toBeFocused();
    await expect(wall(page)).toContainText(t.sala.postEmpty);
    await expectNoBlockingViolations(page, "Publicar vacío");
    expect(sent).toEqual([]);
  });

  test("publicar y borrar la propia: sale arriba, se anuncia, y al borrar el foco va a la siguiente", async ({ page }) => {
    const sent = await fakeMyPost(page, MEMBER_GROUP_ID);
    await openWall(page, MEMBER_GROUP_ID);
    await page.getByRole("textbox", { name: t.sala.postLabel }).fill("  Mi primera publicación  ");
    await page.getByRole("button", { name: t.publish }).click();
    await expect(posts(page)).toHaveCount(2);
    await expect(posts(page).first()).toContainText("Mi primera publicación");
    await expect(page.locator("[data-sala-wall-status]")).toHaveText(t.sala.posted);
    await expect(page.getByRole("textbox", { name: t.sala.postLabel })).toHaveValue("");

    const remove = posts(page).first().getByRole("button", { name: tm.deletePost });
    await remove.click();
    const dialog = page.getByRole("alertdialog", { name: tm.deletePostConfirmTitle });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole("button", { name: tm.cancel })).toBeFocused();
    await expectNoBlockingViolations(page, "Borrar una publicación");
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    await expect(remove).toBeFocused();

    await remove.click();
    await dialog.getByRole("button", { name: tm.delete }).click();
    await expect(dialog).toHaveCount(0);
    await expect(posts(page)).toHaveCount(1);
    await expect(posts(page).first()).toBeFocused();
    await expect(page.locator("[data-sala-wall-status]")).toHaveText(t.sala.postDeleted);
    expect(sent.map((s) => s.method)).toEqual(["POST", "GET", "DELETE"]);
    expect(sent[0].body).toEqual({ content: "Mi primera publicación" });
  });

  test("«Ver anteriores»: trae las 5 que faltan, el foco a la primera nueva y lo anuncia", async ({ page }) => {
    await openWall(page, SECRET_GROUP_ID);
    await expect(posts(page)).toHaveCount(50);
    const older = wall(page).getByRole("button", { name: t.sala.olderPosts });
    await older.click();
    await expect(posts(page)).toHaveCount(55);
    await expect(posts(page).nth(50)).toContainText("Secreto número 51");
    await expect(posts(page).nth(50)).toBeFocused();
    await expect(page.locator("[data-sala-wall-status]")).toHaveText("5 publicaciones más.");
    await expect(older).toHaveCount(0);
    await expect(posts(page).nth(54)).toContainText("Secreto número 55");
  });

  test("reflow a 320 px", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 800 });
    await openWall(page, MEMBER_GROUP_ID);
    await expectNoHorizontalScroll(page, 320);
  });

  for (const width of [375, 1440]) {
    test(`teclado a ${width} px: campo, «Publicar», autor y «Denunciar»; cada parada se ve`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await openWall(page, MEMBER_GROUP_ID);
      const stops = await walkTab(page, 80);
      expect(stops.some((s) => s.tag === "textarea"), "parada en el campo").toBe(true);
      for (const name of [t.publish, "@lucia_lee", "Denunciar"]) {
        expect(stops.some((s) => s.name.includes(name)), `parada en «${name}»`).toBe(true);
      }
      const hidden = stops.filter((s) => !s.visible || !s.indicator);
      expect(hidden, "paradas sin foco visible").toEqual([]);
    });
  }
});
