/**
 * Chat (fase 8.5 C0c): al abrir una conversación con muchos mensajes se baja
 * al último DENTRO de la lista, sin desplazar la página. Antes
 * (`scrollIntoView`) la ventana bajaba 150–400 px: la cabecera de la
 * conversación (volver, nombre, opciones) quedaba oculta bajo la cabecera
 * fija y asomaba el pie. Con la cabecera de «Sala» (64 px, `SALA_MARCA` con
 * la cookie de prueba) el alto de la conversación también encaja.
 *
 * Los mensajes se contestan aquí (30, para que la lista tenga que desplazarse).
 */
import { test, expect, type BrowserContext, type Page } from "@playwright/test";
import { expectNoBlockingViolations, isolateNetwork, open, signIn } from "./helpers";
import es from "../../../messages/es.json";
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { CONVERSATION_ID, USER_ID, FRIEND_ID } = require("./fixtures.cjs");

const t = es.chat;

async function salaCookie(context: BrowserContext, baseURL: string) {
  await context.addCookies([
    { name: "kultura_sala_prueba", value: "1", domain: new URL(baseURL).hostname, path: "/", httpOnly: true, sameSite: "Lax" },
  ]);
}

async function fakeMessages(page: Page) {
  const base = Date.now() - 60 * 60_000;
  const messages = Array.from({ length: 30 }, (_, i) => ({
    id: `00000000-0000-4000-8000-${String(3000 + i).padStart(12, "0")}`,
    content: `Mensaje número ${i + 1}`,
    sender_id: i % 2 ? USER_ID : FRIEND_ID,
    created_at: new Date(base + i * 60_000).toISOString(),
    users: { username: i % 2 ? "a11y_tester" : "lucia_lee", avatar_color: "#7c3aed", avatar_initials: "LL" },
  }));
  await page.route(`**/api/chat/${CONVERSATION_ID}`, (route) =>
    route.request().method() === "GET"
      ? route.fulfill({ contentType: "application/json", body: JSON.stringify({ data: { messages, hasMore: false, currentUserId: USER_ID } }) })
      : route.continue()
  );
  await page.route(`**/api/chat/${CONVERSATION_ID}/read`, (route) =>
    route.fulfill({ contentType: "application/json", body: JSON.stringify({ data: null }) })
  );
}

for (const sala of [false, true]) {
  test.describe(`conversación ${sala ? "con la cabecera de «Sala»" : "con la cabecera de hoy"}`, () => {
    test.beforeEach(async ({ context, baseURL }) => {
      await isolateNetwork(context);
      await signIn(context, baseURL!);
      if (sala) await salaCookie(context, baseURL!);
    });

    test("baja al último mensaje sin desplazar la página: cabecera y campo a la vista", async ({ page }) => {
      await fakeMessages(page);
      await open(page, `/es/chat/${CONVERSATION_ID}`);
      const log = page.getByRole("log");
      // `exact`: el texto de la burbuja; sin él también encaja su contenedor,
      // que tras la medianoche se lee «Mensaje número 30» + «0:01».
      await expect(log.getByText("Mensaje número 30", { exact: true })).toBeVisible();

      // La lista sí ha bajado (el último a la vista)…
      await expect
        .poll(() => log.evaluate((el) => el.scrollHeight - el.scrollTop - el.clientHeight))
        .toBeLessThan(2);
      // …y la ventana no.
      expect(await page.evaluate(() => window.scrollY)).toBe(0);

      const viewport = page.viewportSize()!;
      const back = await page.getByRole("link", { name: t.backToChats }).boundingBox();
      const header = await page.locator("header").first().boundingBox();
      const field = await page.getByRole("textbox", { name: t.messageLabel }).boundingBox();
      // La cabecera de la conversación, debajo de la fija y no tapada por ella.
      expect(back!.y).toBeGreaterThanOrEqual(header!.y + header!.height - 1);
      // El campo de escribir, entero dentro de la ventana (encima de la barra inferior en móvil).
      const nav = page.locator("[data-bottom-nav]");
      const limit = (await nav.isVisible()) ? (await nav.boundingBox())!.y : viewport.height;
      expect(field!.y + field!.height).toBeLessThanOrEqual(limit + 1);

      await expectNoBlockingViolations(page, `chat/${CONVERSATION_ID}${sala ? " (Sala)" : ""}`);
    });
  });
}
