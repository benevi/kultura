/**
 * El campo de escribir de una conversación con «Sala» (fase 8.5 C5): varias
 * líneas con etiqueta para el lector ([Q5], C17); Enter envía en escritorio y
 * salta de línea en el móvil (pantalla táctil); el mensaje que falla se queda
 * con «No se ha enviado», «Reintentar» y «Descartar» y el borrador no se pisa
 * ([Q7], C18); si ya no se puede escribir, la causa en su sitio ([Q8]). La red
 * arranca con `SALA_CHAT=prueba` y este spec entra con la cookie de prueba
 * (salvo el caso «sin cookie»). Sin textos que dependan de la hora.
 */
import { test, expect, type BrowserContext, type Page, type Route } from "@playwright/test";
import { expectNoBlockingViolations, isolateNetwork, open, signIn } from "./helpers";
import es from "../../../messages/es.json";
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { CONVERSATION_MINE_ID, CONVERSATION_LEFT_ID, CONVERSATION_EMPTY_ID, USER_ID } = require("./fixtures.cjs");

const t = es.chat;

async function salaCookie(context: BrowserContext, baseURL: string) {
  await context.addCookies([
    { name: "kultura_sala_prueba", value: "1", domain: new URL(baseURL).hostname, path: "/", httpOnly: true, sameSite: "Lax" },
  ]);
}

const items = (page: Page) => page.locator("[data-sala-message]");
const field = (page: Page) => page.getByRole("textbox", { name: "Mensaje para @benevi" });

/** POST de enviar: responde como el servidor, con el mensaje creado. */
function answerSend(route: Route, status = 201) {
  if (route.request().method() !== "POST") return route.fallback();
  if (status !== 201) return route.fulfill({ status, contentType: "application/json", body: JSON.stringify({ error: { code: "internal", message: "internal" } }) });
  const { content } = route.request().postDataJSON() as { content: string };
  return route.fulfill({
    status: 201,
    contentType: "application/json",
    body: JSON.stringify({
      data: { id: `00000000-0000-4000-8000-${String(Date.now()).slice(-12)}`, content, sender_id: USER_ID, created_at: new Date().toISOString() },
    }),
  });
}

test.beforeEach(async ({ context, baseURL }) => {
  await isolateNetwork(context);
  await signIn(context, baseURL!);
});

test.describe("sin la cookie de prueba", () => {
  test("el campo de hoy, de una línea", async ({ page }) => {
    await open(page, `/es/chat/${CONVERSATION_MINE_ID}`);
    const box = page.getByRole("textbox", { name: t.messageLabel });
    await expect(box).toBeVisible();
    expect(await box.evaluate((el) => el.tagName)).toBe("INPUT");
    expect(await page.locator("[data-sala-chat-composer]").count()).toBe(0);
  });
});

test.describe("con la cookie de prueba", () => {
  test.beforeEach(async ({ context, baseURL }) => {
    await salaCookie(context, baseURL!);
  });

  test("varias líneas, etiqueta para el lector y axe sin bloqueos", async ({ page }) => {
    await open(page, `/es/chat/${CONVERSATION_MINE_ID}`);
    const box = field(page);
    await expect(box).toBeVisible();
    expect(await box.evaluate((el) => el.tagName)).toBe("TEXTAREA");
    await expect(box).toHaveAttribute("placeholder", "Mensaje para @benevi");
    await expect(page.getByRole("button", { name: t.send })).toBeDisabled();
    const oneLine = await box.evaluate((el) => el.getBoundingClientRect().height);
    await box.fill("uno\ndos\ntres");
    const threeLines = await box.evaluate((el) => el.getBoundingClientRect().height);
    expect(threeLines).toBeGreaterThan(oneLine);
    await box.fill(Array.from({ length: 12 }, (_, i) => `línea ${i}`).join("\n"));
    const capped = await box.evaluate((el) => ({ h: el.getBoundingClientRect().height, scroll: el.scrollHeight > el.clientHeight }));
    expect(capped.scroll).toBe(true);
    expect(capped.h).toBeLessThan(threeLines * 2.5);
    await expectNoBlockingViolations(page, "Escribir con «Sala»");
  });

  test("Enter: en escritorio envía y Mayús+Enter salta; en el móvil salta y se envía con el botón", async ({ page, isMobile }) => {
    const sent: string[] = [];
    await page.route(`**/api/chat/${CONVERSATION_MINE_ID}`, (route) => {
      if (route.request().method() === "POST") sent.push((route.request().postDataJSON() as { content: string }).content);
      return answerSend(route);
    });
    await open(page, `/es/chat/${CONVERSATION_MINE_ID}`);
    await expect(items(page)).toHaveCount(2);
    const box = field(page);
    await box.click();
    await page.keyboard.type("primera");
    await page.keyboard.press("Shift+Enter");
    await page.keyboard.type("segunda");
    await expect(box).toHaveValue("primera\nsegunda");
    await page.keyboard.press("Enter");
    if (isMobile) {
      await expect(box).toHaveValue("primera\nsegunda\n");
      expect(sent).toEqual([]);
      await page.getByRole("button", { name: t.send }).click();
    }
    await expect(items(page)).toHaveCount(3);
    expect(sent).toEqual(["primera\nsegunda"]);
    await expect(box).toHaveValue("");
    await expect(box).toBeFocused();
    await expect(items(page).last()).toContainText("primera\nsegunda");
    await expect(items(page).last().locator("[data-sala-send-state]")).toHaveCount(0);
  });

  test("si falla: «No se ha enviado», el borrador sigue; Reintentar lo envía y Descartar lo quita", async ({ page }) => {
    let fail = true;
    await page.route(`**/api/chat/${CONVERSATION_MINE_ID}`, (route) => answerSend(route, fail ? 500 : 201));
    await open(page, `/es/chat/${CONVERSATION_MINE_ID}`);
    await expect(items(page)).toHaveCount(2);
    const box = field(page);
    await box.fill("no llega");
    await page.getByRole("button", { name: t.send }).click();
    const failed = items(page).nth(2);
    await expect(failed.locator('[data-sala-send-state="failed"]')).toHaveText(t.sala.notSent);
    await box.fill("borrador a medias");
    await expect(box).toHaveValue("borrador a medias");
    await expectNoBlockingViolations(page, "Escribir con «Sala», no enviado");

    fail = false;
    const retry = failed.getByRole("button", { name: /^Reintentar tu mensaje de las \d\d:\d\d$/ });
    await retry.focus();
    await page.keyboard.press("Enter");
    await expect(items(page).nth(2).locator("[data-sala-send-state]")).toHaveCount(0);
    await expect(items(page).nth(2)).toContainText("no llega");
    await expect(box).toBeFocused();
    await expect(box).toHaveValue("borrador a medias");

    fail = true;
    await page.getByRole("button", { name: t.send }).click();
    const again = items(page).nth(3);
    await expect(again.locator('[data-sala-send-state="failed"]')).toBeVisible();
    await again.getByRole("button", { name: /^Descartar tu mensaje de las \d\d:\d\d$/ }).click();
    await expect(items(page)).toHaveCount(3);
    await expect(box).toBeFocused();
  });

  test("si ya no se puede escribir, la causa en el sitio del campo", async ({ page }) => {
    await open(page, `/es/chat/${CONVERSATION_LEFT_ID}`);
    await expect(page.locator("[data-sala-chat-cannot-write]")).toContainText(t.sala.cannotWriteLeft);
    await expect(page.getByRole("textbox")).toHaveCount(0);
    await open(page, `/es/chat/${CONVERSATION_EMPTY_ID}`);
    await expect(page.locator("[data-sala-chat-cannot-write]")).toContainText(t.sala.cannotWrite);
    await expectNoBlockingViolations(page, "Escribir con «Sala», no se puede");
  });
});
