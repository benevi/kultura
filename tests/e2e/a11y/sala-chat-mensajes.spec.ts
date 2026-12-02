/**
 * Los mensajes de una conversación con «Sala» (fase 8.5 C4): por día con un
 * `h2` y un `ol` (C9); cada mensaje un `li` con «@nombre» o «Tú» y `<time>`
 * (C8); acciones con nombre propio ([Q4], C10); borrar con confirmación y el
 * foco al siguiente o al campo; «Ver mensajes anteriores» con el cursor
 * (created_at, id) (C25), anuncio y foco (C6); vacío (C20). La red arranca con
 * `SALA_CHAT=prueba` y este spec entra con la cookie de prueba (salvo el caso
 * «sin cookie»).
 *
 * Sin textos que dependan de la hora: los rótulos de día solo se comprueban
 * con fechas fijas de 2025 (no son «Hoy» ni «Ayer»); la hora, por patrón.
 */
import { test, expect, type BrowserContext, type Page } from "@playwright/test";
import { expectNoBlockingViolations, isolateNetwork, open, signIn } from "./helpers";
import es from "../../../messages/es.json";
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { CONVERSATION_ID, CONVERSATION_MINE_ID, CONVERSATION_EMPTY_ID, USER_ID, FRIEND_ID } = require("./fixtures.cjs");

const t = es.chat;
const m = es.moderation;

async function salaCookie(context: BrowserContext, baseURL: string) {
  await context.addCookies([
    { name: "kultura_sala_prueba", value: "1", domain: new URL(baseURL).hostname, path: "/", httpOnly: true, sameSite: "Lax" },
  ]);
}

const LOG = "[data-sala-chat-log]";
const items = (page: Page) => page.locator("[data-sala-message]");

/** Mensajes de 2025 con fecha fija: dos días, alternando quién escribe. */
function page2025(from: number, n: number, day: number) {
  return Array.from({ length: n }, (_, i) => {
    const k = from + i;
    const mine = k % 2 === 0;
    return {
      id: `00000000-0000-4000-8000-${String(7000 + k).padStart(12, "0")}`,
      content: `Mensaje fijo ${k}`,
      sender_id: mine ? USER_ID : FRIEND_ID,
      created_at: new Date(Date.UTC(2025, 2, day, 10, k)).toISOString(),
      users: { username: mine ? "a11y_tester" : "lucia_lee", avatar_color: "#7c3aed", avatar_initials: "LL" },
    };
  });
}

test.beforeEach(async ({ context, baseURL }) => {
  await isolateNetwork(context);
  await signIn(context, baseURL!);
});

test.describe("sin la cookie de prueba", () => {
  test("los mensajes de hoy, sin «Sala»", async ({ page }) => {
    await open(page, `/es/chat/${CONVERSATION_MINE_ID}`);
    await expect(page.getByRole("log").getByText("Te la paso esta noche", { exact: false })).toBeVisible();
    expect(await page.locator(LOG).count()).toBe(0);
    expect(await items(page).count()).toBe(0);
  });
});

test.describe("con la cookie de prueba", () => {
  test.beforeEach(async ({ context, baseURL }) => {
    await salaCookie(context, baseURL!);
  });

  test("por día un `h2` y un `ol`; «@nombre» o «Tú», `<time>` y acciones con nombre propio; axe sin bloqueos", async ({ page }) => {
    await open(page, `/es/chat/${CONVERSATION_MINE_ID}`);
    const log = page.locator(LOG);
    await expect(items(page)).toHaveCount(2);
    expect(await log.getByRole("heading", { level: 2 }).count()).toBeGreaterThanOrEqual(1);
    expect(await log.getByRole("list").count()).toBeGreaterThanOrEqual(1);
    const [theirs, mine] = [items(page).nth(0), items(page).nth(1)];
    await expect(theirs).toContainText("@benevi");
    await expect(mine.getByText(t.you, { exact: true })).toHaveClass(/sr-only/);
    await expect(theirs.locator("time")).toHaveAttribute("datetime", /^\d{4}-\d\d-\d\dT/);
    await expect(theirs.locator("time")).toHaveText(/^\d\d:\d\d$/);
    await expect(mine.getByRole("button", { name: /^Borrar tu mensaje de las \d\d:\d\d$/ })).toBeVisible();
    await expect(theirs.getByRole("button", { name: /^Denunciar mensaje: @benevi, \d\d:\d\d$/ })).toBeVisible();
    await expectNoBlockingViolations(page, "Mensajes con «Sala»");
  });

  test("borrar con el teclado: pregunta (axe limpio), borra, lo anuncia y el foco va al campo", async ({ page }) => {
    const deleted: string[] = [];
    await page.route(`**/api/chat/${CONVERSATION_MINE_ID}/messages/*`, async (route) => {
      if (route.request().method() !== "DELETE") return route.fallback();
      deleted.push(route.request().url().split("/").pop()!);
      await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ data: null }) });
    });
    await open(page, `/es/chat/${CONVERSATION_MINE_ID}`);
    const button = items(page).nth(1).getByRole("button", { name: /^Borrar tu mensaje/ });
    await button.focus();
    await page.keyboard.press("Enter");
    const dialog = page.getByRole("alertdialog", { name: t.sala.deleteTitle });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole("button", { name: m.cancel })).toBeFocused();
    await expectNoBlockingViolations(page, "Mensajes con «Sala», borrar", '[role="alertdialog"]');
    await dialog.getByRole("button", { name: m.delete }).click();
    await expect(dialog).toHaveCount(0);
    await expect(items(page)).toHaveCount(1);
    expect(deleted).toEqual(["00000000-0000-4000-8000-000000000c22"]);
    await expect(page.locator("[data-sala-chat-messages-live]")).toHaveText(t.sala.messageDeleted);
    await expect(page.getByRole("textbox", { name: t.messageLabel })).toBeFocused();
  });

  test("Cancelar devuelve el foco al botón de borrar", async ({ page }) => {
    await open(page, `/es/chat/${CONVERSATION_MINE_ID}`);
    const button = items(page).nth(1).getByRole("button", { name: /^Borrar tu mensaje/ });
    await button.click();
    await page.getByRole("alertdialog").getByRole("button", { name: m.cancel }).click();
    await expect(button).toBeFocused();
    await expect(items(page)).toHaveCount(2);
  });

  test("«Ver mensajes anteriores»: cursor (created_at, id), sin leerlos, cuántos y el foco al primero", async ({ page }) => {
    const first = page2025(10, 6, 11);
    const older = page2025(0, 4, 10);
    const asked: string[] = [];
    await page.route(`**/api/chat/${CONVERSATION_ID}?*`, (route) => {
      asked.push(new URL(route.request().url()).search);
      return route.fulfill({ contentType: "application/json", body: JSON.stringify({ data: { messages: older, hasMore: false, currentUserId: USER_ID } }) });
    });
    await page.route(`**/api/chat/${CONVERSATION_ID}`, (route) =>
      route.request().method() === "GET"
        ? route.fulfill({ contentType: "application/json", body: JSON.stringify({ data: { messages: first, hasMore: true, currentUserId: USER_ID } }) })
        : route.fallback()
    );
    await page.route(`**/api/chat/${CONVERSATION_ID}/read`, (route) =>
      route.fulfill({ contentType: "application/json", body: JSON.stringify({ data: null }) })
    );
    await open(page, `/es/chat/${CONVERSATION_ID}`);
    await expect(items(page)).toHaveCount(6);
    await expect(page.locator(LOG).getByRole("heading", { level: 2 })).toHaveText(["11 de marzo de 2025"]);
    await expectNoBlockingViolations(page, "Mensajes con «Sala», con anteriores");

    const more = page.getByRole("button", { name: t.loadOlder });
    await more.focus();
    await page.keyboard.press("Enter");
    await expect(items(page)).toHaveCount(10);
    const params = new URLSearchParams(asked[0]);
    expect(params.get("before")).toBe(first[0].created_at);
    expect(params.get("beforeId")).toBe(first[0].id);
    await expect(page.locator("[data-sala-chat-messages-live]")).toHaveText("4 mensajes anteriores");
    await expect(items(page).first()).toBeFocused();
    await expect(more).toHaveCount(0);
    await expect(page.locator(LOG).getByRole("heading", { level: 2 })).toHaveText(["10 de marzo de 2025", "11 de marzo de 2025"]);
  });

  test("vacía: «Aún no os habéis escrito. Saluda a @x.»", async ({ page }) => {
    await open(page, `/es/chat/${CONVERSATION_EMPTY_ID}`);
    await expect(page.locator("[data-sala-chat-empty]")).toHaveText(t.sala.emptyConversation.replace("{username}", "bruno_bloqueado"));
    await expect(items(page)).toHaveCount(0);
  });
});
