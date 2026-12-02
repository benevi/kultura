/**
 * Mensajes con «Sala» (fase 8.5 C1): `h1` «Mensajes», las conversaciones
 * leídas en el servidor en una lista con nombre; por fila, el «@nombre» como
 * único enlace, la fecha en `<time>`, el último mensaje («Tú: …» si es tuyo)
 * y «Sin leer» en texto; «Nueva conversación» (C2) en un `SalaDialog` con los
 * amigos: «Ver conversación» si ya la hay, «Escribir a @x» si no, el foco
 * dentro y el error en la fila (el buscador, desde 8 amigos, en unitarios). La red arranca con `SALA_CHAT=prueba` (`env.cjs`)
 * y este spec entra con la cookie de prueba; con `SALA_CHAT=1` también pasa
 * (salvo el caso «sin cookie»).
 *
 * Datos del simulado: con `lucia_lee` (sin leer), con `benevi` (la última es
 * tuya), con `marta_amiga` (salió) y con `bruno_bloqueado` (vacía); amigas
 * `lucia_lee` y `marta_amiga`. Abrir una conversación se contesta aquí.
 */
import { test, expect, type BrowserContext, type Page } from "@playwright/test";
import { expectNoBlockingViolations, expectNoHorizontalScroll, isolateNetwork, open, signIn, walkTab } from "./helpers";
import es from "../../../messages/es.json";
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { CONVERSATION_ID } = require("./fixtures.cjs");

const CHAT = "[data-sala-chat]";
const t = es.chat;
const writeTo = (username: string) => t.sala.writeTo.replace("{username}", username);
const viewWith = (username: string) => t.sala.viewWith.replace("{username}", username);
const MARTA_ID = "00000000-0000-4000-8000-000000000006";

async function salaCookie(context: BrowserContext, baseURL: string) {
  await context.addCookies([
    { name: "kultura_sala_prueba", value: "1", domain: new URL(baseURL).hostname, path: "/", httpOnly: true, sameSite: "Lax" },
  ]);
}

async function openChat(page: Page) {
  await open(page, "/es/chat");
  await expect(page.locator(CHAT)).toBeVisible();
}

const list = (page: Page) => page.getByRole("list", { name: t.sala.listTitle });

test.beforeEach(async ({ context, baseURL }) => {
  await isolateNetwork(context);
  await signIn(context, baseURL!);
});

test.describe("sin la cookie de prueba", () => {
  test.skip(process.env.SALA_CHAT === "1", "con SALA_CHAT=1 la ven todos");

  test("Mensajes de hoy, sin «Sala» ni sus hojas", async ({ page }) => {
    await open(page, "/es/chat");
    await expect(page.locator(CHAT)).toHaveCount(0);
    await expect(page.getByRole("heading", { level: 1, name: t.title })).toBeVisible();
    // La lista de hoy se pide en el navegador: con el simulado, las cuatro.
    await expect(page.locator(`a[href$="/chat/${CONVERSATION_ID}"]`)).toBeVisible();
    const salaSheets = await page.$$eval('link[rel="stylesheet"]', (links) =>
      links.map((l) => (l as HTMLLinkElement).href).filter((href) => /sala/i.test(href))
    );
    expect(salaSheets, "hojas de «Sala» en Mensajes de hoy").toEqual([]);
    await expectNoBlockingViolations(page, "Mensajes de hoy");
  });
});

test.describe("con la cookie de prueba", () => {
  test.beforeEach(async ({ context, baseURL }) => {
    await salaCookie(context, baseURL!);
  });

  test("un h1, la lista con nombre, un enlace por fila, «Sin leer» en texto y axe sin bloqueos", async ({ page }) => {
    await openChat(page);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(t.title);
    const rows = list(page).getByRole("listitem");
    await expect(rows).toHaveCount(4);
    // Un enlace por fila: el «@nombre» (el avatar es adorno), en orden del más reciente.
    expect(await list(page).getByRole("link").allTextContents()).toEqual([
      "@lucia_lee",
      "@benevi",
      t.sala.otherLeft,
      "@bruno_bloqueado",
    ]);
    await expect(list(page).getByRole("link").first()).toHaveAttribute("href", `/es/chat/${CONVERSATION_ID}`);
    await expect(rows.nth(0)).toContainText("¿Has visto Origen?");
    await expect(rows.nth(0)).toContainText(t.sala.unread);
    await expect(rows.nth(1)).toContainText(t.sala.mine.replace("{content}", "Te la paso esta noche"));
    await expect(rows.nth(3)).toContainText(t.sala.noMessages);
    for (const i of [1, 2, 3]) await expect(rows.nth(i)).not.toContainText(t.sala.unread);
    // La fecha, en `<time>` con su `datetime`.
    await expect(rows.nth(0).locator("time")).toHaveAttribute("datetime", /^2026-10-01T10:00:00/);
    await expectNoBlockingViolations(page, "Mensajes con «Sala»");
  });

  for (const width of [320, 375]) {
    test(`reflow a ${width} px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      await openChat(page);
      await expectNoHorizontalScroll(page, width);
    });
  }

  for (const width of [375, 1440]) {
    test(`teclado a ${width} px: cada conversación y «Nueva conversación» se alcanzan y cada parada se ve`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await openChat(page);
      const stops = await walkTab(page, 60);
      for (const name of [t.startChat, "@lucia_lee", "@benevi", t.sala.otherLeft, "@bruno_bloqueado"]) {
        expect(stops.some((s) => s.name.includes(name)), `parada en «${name}»`).toBe(true);
      }
      const hidden = stops.filter((s) => !s.visible || !s.indicator);
      expect(hidden, "paradas sin foco visible").toEqual([]);
    });
  }

  test("«Nueva conversación»: diálogo con los amigos, foco dentro, axe limpio y Esc devuelve el foco", async ({ page }) => {
    await openChat(page);
    const opener = page.getByRole("button", { name: t.startChat });
    await opener.click();
    const dialog = page.getByRole("dialog", { name: t.sala.newTitle });
    await expect(dialog).toBeVisible();
    // Con `lucia_lee` ya hay conversación: «Ver conversación», que la abre.
    const view = dialog.getByRole("link", { name: viewWith("lucia_lee") });
    await expect(view).toHaveAttribute("href", `/es/chat/${CONVERSATION_ID}`);
    await expect(dialog.getByRole("button", { name: writeTo("lucia_lee") })).toHaveCount(0);
    // `marta_amiga` salió de la suya: «Escribir» (la reabre).
    await expect(dialog.getByRole("button", { name: writeTo("marta_amiga") })).toBeVisible();
    // Con dos amigos no hay buscador; el foco, en la acción del primero.
    await expect(dialog.getByRole("searchbox")).toHaveCount(0);
    await expect(view).toBeFocused();
    await expectNoBlockingViolations(page, "Mensajes con «Sala», nueva conversación", '[role="dialog"]');
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    await expect(opener).toBeFocused();
  });

  for (const width of [375, 1440]) {
    test(`teclado a ${width} px en «Nueva conversación»: el foco no sale, pasa por todo y se ve`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await openChat(page);
      const opener = page.getByRole("button", { name: t.startChat });
      await opener.focus();
      await page.keyboard.press("Enter");
      const dialog = page.getByRole("dialog", { name: t.sala.newTitle });
      await expect(dialog.getByRole("link", { name: viewWith("lucia_lee") })).toBeFocused();
      const names = new Set<string>();
      for (let i = 0; i < 8; i++) {
        await page.keyboard.press("Tab");
        const stop = await page.evaluate(() => {
          const el = document.activeElement as HTMLElement | null;
          if (!el) return null;
          const style = getComputedStyle(el);
          const indicator =
            (style.outlineStyle !== "none" && parseFloat(style.outlineWidth) > 0) ||
            (style.boxShadow !== "none" && style.boxShadow !== "");
          const r = el.getBoundingClientRect();
          const visible = r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < window.innerHeight;
          return {
            inside: !!el.closest('[role="dialog"]'),
            name: el.getAttribute("aria-label") ?? el.textContent?.trim() ?? "",
            indicator,
            visible,
          };
        });
        expect(stop?.inside, `Tab ${i + 1} sale del diálogo`).toBe(true);
        expect(stop?.visible && stop?.indicator, `Tab ${i + 1} (${stop?.name}) sin foco visible`).toBe(true);
        names.add(stop!.name);
      }
      for (const name of [viewWith("lucia_lee"), "@lucia_lee", writeTo("marta_amiga"), "@marta_amiga", es.common.close]) {
        expect([...names].some((n) => n.includes(name)), `parada en «${name}»`).toBe(true);
      }
    });
  }

  test("«Escribir a @x» abre la conversación con el idioma de la página", async ({ page }) => {
    const sent: unknown[] = [];
    await page.route("**/api/chat", async (route) => {
      if (route.request().method() !== "POST") return route.fallback();
      sent.push(route.request().postDataJSON());
      await route.fulfill({ status: 201, contentType: "application/json", body: JSON.stringify({ data: { conversationId: CONVERSATION_ID } }) });
    });
    await openChat(page);
    await page.getByRole("button", { name: t.startChat }).click();
    await page.getByRole("dialog").getByRole("button", { name: writeTo("marta_amiga") }).click();
    await expect(page).toHaveURL(new RegExp(`/es/chat/${CONVERSATION_ID}$`));
    expect(sent).toEqual([{ targetUserId: MARTA_ID }]);
  });

  test("si abrir falla, el error queda en la fila, unido al botón; el foco no se mueve y axe sigue limpio", async ({ page }) => {
    await page.route("**/api/chat", async (route) => {
      if (route.request().method() !== "POST") return route.fallback();
      await route.fulfill({ status: 500, contentType: "application/json", body: JSON.stringify({ error: { code: "internal", message: "x" } }) });
    });
    await openChat(page);
    await page.getByRole("button", { name: t.startChat }).click();
    const dialog = page.getByRole("dialog", { name: t.sala.newTitle });
    const write = dialog.getByRole("button", { name: writeTo("marta_amiga") });
    await write.focus();
    await page.keyboard.press("Enter");
    const text = t.sala.openError.replace("{username}", "marta_amiga");
    const row = dialog.getByRole("listitem").filter({ has: page.getByRole("button", { name: writeTo("marta_amiga") }) });
    await expect(row.getByText(text)).toBeVisible();
    await expect(write).toHaveAccessibleDescription(text);
    await expect(write).toBeFocused();
    await expect(write).toBeEnabled();
    await expect(page).toHaveURL(/\/es\/chat$/);
    await expectNoBlockingViolations(page, "Mensajes con «Sala», error al abrir", '[role="dialog"]');
  });
});
