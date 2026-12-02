/**
 * Una conversación con «Sala» (fase 8.5 C3): la cabecera con `h1` «@nombre»
 * y la pestaña con el nombre (C7); «Opciones» (botón con `aria-expanded`) que
 * abre en el flujo ver perfil, denunciar, bloquear y salir; Bloquear y Salir
 * con `SalaConfirmDialog`; el bloqueo llega del servidor (C19, [Q3]); sin el
 * pie del armazón ([Q12]). La red arranca con `SALA_CHAT=prueba` y este spec
 * entra con la cookie de prueba (salvo el caso «sin cookie»).
 *
 * Datos del simulado: la conversación con `lucia_lee` (amiga) y la de
 * `bruno_bloqueado` (bloqueado por el usuario de prueba). Bloquear y salir se
 * contestan aquí.
 */
import { test, expect, type BrowserContext, type Page } from "@playwright/test";
import { expectNoBlockingViolations, expectNoHorizontalScroll, isolateNetwork, open, signIn } from "./helpers";
import es from "../../../messages/es.json";
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { CONVERSATION_ID, CONVERSATION_EMPTY_ID, FRIEND_ID } = require("./fixtures.cjs");

const t = es.chat;
const m = es.moderation;
const fill = (text: string, username: string) => text.replace("{username}", username);

async function salaCookie(context: BrowserContext, baseURL: string) {
  await context.addCookies([
    { name: "kultura_sala_prueba", value: "1", domain: new URL(baseURL).hostname, path: "/", httpOnly: true, sameSite: "Lax" },
  ]);
}

async function openConversation(page: Page, id = CONVERSATION_ID) {
  await open(page, `/es/chat/${id}`);
  await expect(page.locator("[data-sala-chat-conversation]")).toBeVisible();
}

const optionsButton = (page: Page, username = "lucia_lee") =>
  page.getByRole("button", { name: fill(t.sala.optionsWith, username) });

test.beforeEach(async ({ context, baseURL }) => {
  await isolateNetwork(context);
  await signIn(context, baseURL!);
});

test.describe("sin la cookie de prueba", () => {
  test("la conversación de hoy: sin «Sala», la pestaña «Mensajes» y con el pie", async ({ page }) => {
    await open(page, `/es/chat/${CONVERSATION_ID}`);
    await expect(page.getByRole("link", { name: t.backToChats })).toBeVisible();
    expect(await page.locator("[data-sala-chat-conversation]").count()).toBe(0);
    await expect(page).toHaveTitle(/^Mensajes · /);
    await expect(page.getByRole("contentinfo")).toHaveCount(1);
  });
});

test.describe("con la cookie de prueba", () => {
  test.beforeEach(async ({ context, baseURL }) => {
    await salaCookie(context, baseURL!);
  });

  test("`h1` «@nombre», la pestaña con el nombre, sin pie y axe sin bloqueos", async ({ page }) => {
    await openConversation(page);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("@lucia_lee");
    await expect(page).toHaveTitle(new RegExp(`^${fill(t.sala.tabTitle, "lucia_lee")} · `));
    await expect(page.getByRole("link", { name: t.backToChats })).toHaveAttribute("href", "/es/chat");
    // [Q12] Sin el pie aquí; en la lista sigue.
    await expect(page.getByRole("contentinfo")).toHaveCount(0);
    await expectNoBlockingViolations(page, "Conversación con «Sala»");
    await page.getByRole("link", { name: t.backToChats }).click();
    await expect(page).toHaveURL(/\/es\/chat$/);
    await expect(page.getByRole("contentinfo")).toHaveCount(1);
  });

  for (const width of [320, 375]) {
    test(`reflow a ${width} px con las opciones abiertas`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      await openConversation(page);
      await optionsButton(page).click();
      await expect(page.getByRole("button", { name: fill(t.sala.block, "lucia_lee") })).toBeVisible();
      await expectNoHorizontalScroll(page, width);
    });
  }

  test("teclado: «Opciones» abre el panel en el flujo, se recorre entero y Escape vuelve a «Opciones»", async ({ page }) => {
    await openConversation(page);
    const toggle = optionsButton(page);
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    await toggle.focus();
    await page.keyboard.press("Enter");
    await expect(toggle).toHaveAttribute("aria-expanded", "true");
    const names: string[] = [];
    for (let i = 0; i < 4; i++) {
      await page.keyboard.press("Tab");
      names.push(
        await page.evaluate(() => {
          const el = document.activeElement as HTMLElement;
          return el.getAttribute("aria-label") ?? el.textContent?.trim() ?? "";
        })
      );
      const visible = await page.evaluate(() => {
        const el = document.activeElement as HTMLElement;
        const s = getComputedStyle(el);
        const r = el.getBoundingClientRect();
        const ring = (s.outlineStyle !== "none" && parseFloat(s.outlineWidth) > 0) || (s.boxShadow !== "none" && s.boxShadow !== "");
        return ring && r.width > 0 && r.bottom > 0 && r.top < window.innerHeight;
      });
      expect(visible, `parada ${i + 1} (${names[i]}) sin foco visible`).toBe(true);
    }
    expect(names[0]).toContain(fill(t.sala.viewProfile, "lucia_lee"));
    expect(names[2]).toBe(fill(t.sala.block, "lucia_lee"));
    expect(names[3]).toBe(t.sala.leave);
    await page.keyboard.press("Escape");
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    await expect(toggle).toBeFocused();
  });

  test("bloquear: pregunta con el nombre (axe limpio), bloquea, lo dice y el foco vuelve a «Opciones»", async ({ page }) => {
    const sent: unknown[] = [];
    await page.route("**/api/friends/blocks", async (route) => {
      if (route.request().method() !== "POST") return route.fallback();
      sent.push(route.request().postDataJSON());
      await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ data: null }) });
    });
    await openConversation(page);
    await optionsButton(page).click();
    await page.getByRole("button", { name: fill(t.sala.block, "lucia_lee") }).click();
    const dialog = page.getByRole("alertdialog", { name: fill(t.sala.blockTitle, "lucia_lee") });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole("button", { name: m.cancel })).toBeFocused();
    await expectNoBlockingViolations(page, "Conversación con «Sala», bloquear", '[role="alertdialog"]');
    await dialog.getByRole("button", { name: m.block }).click();
    await expect(dialog).toHaveCount(0);
    expect(sent).toEqual([{ userId: FRIEND_ID }]);
    await expect(page.locator("[data-sala-chat-header-live]")).toHaveText(fill(t.sala.blockedNotice, "lucia_lee"));
    await expect(page.getByRole("button", { name: fill(t.sala.block, "lucia_lee") })).toHaveCount(0);
    await expect(page.getByRole("link", { name: t.sala.unblockInFriends })).toHaveAttribute("href", "/es/friends");
    await expect(optionsButton(page)).toBeFocused();
  });

  test("ya bloqueado (del servidor): no ofrece «Bloquear» y dice dónde desbloquear ([Q3])", async ({ page }) => {
    await openConversation(page, CONVERSATION_EMPTY_ID);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("@bruno_bloqueado");
    await optionsButton(page, "bruno_bloqueado").click();
    await expect(page.getByText(fill(t.sala.blockedNotice, "bruno_bloqueado"))).toBeVisible();
    await expect(page.getByRole("button", { name: fill(t.sala.block, "bruno_bloqueado") })).toHaveCount(0);
    await expect(page.getByRole("link", { name: t.sala.unblockInFriends })).toBeVisible();
    await expectNoBlockingViolations(page, "Conversación con «Sala», bloqueado");
  });

  test("salir: pregunta con el nombre, Escape cancela y devuelve el foco; al confirmar vuelve a la lista", async ({ page }) => {
    const sent: string[] = [];
    await page.route(`**/api/chat/${CONVERSATION_ID}`, async (route) => {
      if (route.request().method() !== "DELETE") return route.fallback();
      sent.push(route.request().method());
      await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ data: null }) });
    });
    await openConversation(page);
    await optionsButton(page).click();
    const leave = page.getByRole("button", { name: t.sala.leave });
    await leave.click();
    const dialog = page.getByRole("alertdialog", { name: fill(t.sala.leaveTitle, "lucia_lee") });
    await expect(dialog).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    await expect(leave).toBeFocused();
    expect(sent).toEqual([]);
    await leave.click();
    await dialog.getByRole("button", { name: t.sala.leave }).click();
    await expect(page).toHaveURL(/\/es\/chat$/);
    expect(sent).toEqual(["DELETE"]);
  });
});
