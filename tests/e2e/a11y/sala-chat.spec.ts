/**
 * Mensajes con «Sala» (fase 8.5 C1): `h1` «Mensajes», las conversaciones
 * leídas en el servidor en una lista con nombre; por fila, el «@nombre» como
 * único enlace, la fecha en `<time>`, el último mensaje («Tú: …» si es tuyo)
 * y «Sin leer» en texto; «Nueva conversación» en un `SalaDialog` con los
 * amigos y «Escribir a @x». La red arranca con `SALA_CHAT=prueba` (`env.cjs`)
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

  test("«Nueva conversación»: diálogo con los amigos, axe limpio y Esc devuelve el foco", async ({ page }) => {
    await openChat(page);
    const opener = page.getByRole("button", { name: t.startChat });
    await opener.click();
    const dialog = page.getByRole("dialog", { name: t.sala.newTitle });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole("button", { name: writeTo("lucia_lee") })).toBeVisible();
    await expect(dialog.getByRole("button", { name: writeTo("marta_amiga") })).toBeVisible();
    await expectNoBlockingViolations(page, "Mensajes con «Sala», nueva conversación", '[role="dialog"]');
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    await expect(opener).toBeFocused();
  });

  test("«Escribir a @x» abre la conversación con el idioma de la página", async ({ page }) => {
    const sent: unknown[] = [];
    await page.route("**/api/chat", async (route) => {
      if (route.request().method() !== "POST") return route.fallback();
      sent.push(route.request().postDataJSON());
      await route.fulfill({ status: 201, contentType: "application/json", body: JSON.stringify({ data: { conversationId: CONVERSATION_ID } }) });
    });
    await openChat(page);
    await page.getByRole("button", { name: t.startChat }).click();
    await page.getByRole("dialog").getByRole("button", { name: writeTo("lucia_lee") }).click();
    await expect(page).toHaveURL(new RegExp(`/es/chat/${CONVERSATION_ID}$`));
    expect(sent).toEqual([{ targetUserId: "00000000-0000-4000-8000-000000000002" }]);
  });
});
