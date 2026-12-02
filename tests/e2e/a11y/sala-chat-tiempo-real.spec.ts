/**
 * Lo que llega a una conversación con «Sala» (fase 8.5 C6). El simulado no
 * tiene websocket, así que aquí se prueba la recuperación: al volver a la
 * pestaña se piden los que faltan (`GET /api/chat/[id]?after=&afterId=`,
 * C11) y llegan como llegarían en vivo. Leyendo arriba, «N mensajes nuevos»
 * lleva el foco al primero ([Q6]); al final, entran y se anuncian cortos. La
 * recepción en vivo de verdad la prueba el CUJ `chat-tiempo-real.spec.ts`
 * (dos navegadores contra Supabase local). Fechas fijas de 2025.
 */
import { test, expect, type BrowserContext, type Page } from "@playwright/test";
import { expectNoBlockingViolations, isolateNetwork, open, signIn } from "./helpers";
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { CONVERSATION_ID, USER_ID, FRIEND_ID } = require("./fixtures.cjs");

async function salaCookie(context: BrowserContext, baseURL: string) {
  await context.addCookies([
    { name: "kultura_sala_prueba", value: "1", domain: new URL(baseURL).hostname, path: "/", httpOnly: true, sameSite: "Lax" },
  ]);
}

const items = (page: Page) => page.locator("[data-sala-message]");
const live = (page: Page) => page.locator("[data-sala-chat-messages-live]");

function row(k: number, mine: boolean) {
  return {
    id: `00000000-0000-4000-8000-${String(8000 + k).padStart(12, "0")}`,
    content: `Mensaje ${k}`,
    sender_id: mine ? USER_ID : FRIEND_ID,
    created_at: new Date(Date.UTC(2025, 2, 11, 9, k)).toISOString(),
    users: { username: mine ? "a11y_tester" : "lucia_lee", avatar_color: "#7c3aed", avatar_initials: "LL" },
  };
}

/** 30 mensajes de entrada; lo que pida `?after=` devuelve `newer` una vez. */
async function conversation(page: Page, newer: ReturnType<typeof row>[]) {
  const first = Array.from({ length: 30 }, (_, i) => row(i, i % 2 === 0));
  const asked: string[] = [];
  let pending = newer;
  await page.route(`**/api/chat/${CONVERSATION_ID}?*`, (route) => {
    asked.push(new URL(route.request().url()).search);
    const body = { data: { messages: pending, hasMore: false, currentUserId: USER_ID } };
    pending = [];
    return route.fulfill({ contentType: "application/json", body: JSON.stringify(body) });
  });
  await page.route(`**/api/chat/${CONVERSATION_ID}`, (route) =>
    route.request().method() === "GET"
      ? route.fulfill({ contentType: "application/json", body: JSON.stringify({ data: { messages: first, hasMore: false, currentUserId: USER_ID } }) })
      : route.fallback()
  );
  await page.route(`**/api/chat/${CONVERSATION_ID}/read`, (route) =>
    route.fulfill({ contentType: "application/json", body: JSON.stringify({ data: null }) })
  );
  return { first, asked };
}

const backToTab = (page: Page) => page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));

test.beforeEach(async ({ context, baseURL }) => {
  await isolateNetwork(context);
  await signIn(context, baseURL!);
});

test.describe("con la cookie de prueba", () => {
  test.beforeEach(async ({ context, baseURL }) => {
    await salaCookie(context, baseURL!);
  });

  test("leyendo arriba: al volver a la pestaña, «2 mensajes nuevos» lleva el foco al primero", async ({ page }) => {
    const { first, asked } = await conversation(page, [row(40, false), row(41, false)]);
    await open(page, `/es/chat/${CONVERSATION_ID}`);
    await expect(items(page)).toHaveCount(30);
    await page.locator("[data-sala-chat-log]").evaluate((el) => (el.scrollTop = 0));
    await backToTab(page);
    await expect(items(page)).toHaveCount(32);
    const last = first[first.length - 1];
    const params = new URLSearchParams(asked[0]);
    expect(params.get("after")).toBe(last.created_at);
    expect(params.get("afterId")).toBe(last.id);
    const button = page.getByRole("button", { name: "2 mensajes nuevos" });
    await expect(button).toBeVisible();
    await expect(live(page)).toHaveText("2 mensajes nuevos");
    await expectNoBlockingViolations(page, "Mensajes nuevos con «Sala»");
    await button.focus();
    await page.keyboard.press("Enter");
    await expect(items(page).nth(30)).toBeFocused();
    await expect(items(page).nth(30)).toContainText("Mensaje 40");
    await expect(button).toHaveCount(0);
  });

  test("al final: entra y se anuncia corto, sin botón", async ({ page }) => {
    await conversation(page, [row(50, false)]);
    await open(page, `/es/chat/${CONVERSATION_ID}`);
    await expect(items(page)).toHaveCount(30);
    await page.locator("[data-sala-chat-log]").evaluate((el) => (el.scrollTop = el.scrollHeight));
    await backToTab(page);
    await expect(items(page)).toHaveCount(31);
    await expect(live(page)).toHaveText("@lucia_lee: Mensaje 50");
    await expect(page.locator("[data-sala-chat-unseen]")).toHaveCount(0);
    await expect(page.locator("[data-sala-chat-log]")).toHaveAttribute("aria-live", "off");
  });

  test("sin websocket no se avisa de «sin conexión» (solo si estuvo viva)", async ({ page }) => {
    await conversation(page, []);
    await open(page, `/es/chat/${CONVERSATION_ID}`);
    await expect(items(page)).toHaveCount(30);
    await page.waitForTimeout(1500);
    await expect(page.locator("[data-sala-chat-connection]")).toHaveCount(0);
  });
});

test.describe("sin la cookie de prueba", () => {
  test("la conversación de hoy no pide los que faltan al volver a la pestaña", async ({ page }) => {
    const { asked } = await conversation(page, [row(60, false)]);
    await open(page, `/es/chat/${CONVERSATION_ID}`);
    await expect(page.getByRole("log").getByText("Mensaje 29", { exact: true })).toBeVisible();
    await backToTab(page);
    await page.waitForTimeout(800);
    expect(asked).toEqual([]);
    expect(await page.locator("[data-sala-chat-unseen]").count()).toBe(0);
  });
});
