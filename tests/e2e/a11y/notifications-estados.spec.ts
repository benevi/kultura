/**
 * Avisos: el error y la lista a 320 px (fase 8.5 Av0d).
 *
 * - Error de carga (A12): antes era un recuadro sin encabezado que decía
 *   «Reintenta.» sin nada con qué. Ahora, un `h2` y «Reintentar», que recarga
 *   la página entera. El fallo lo provoca el simulado (`/__test/fail`): la
 *   lista se lee en el servidor, donde `page.route` no llega.
 * - 320 px (A10, 1.4.10): el mensaje de una recomendación iba en una línea con
 *   puntos suspensivos y no se podía leer entero. Ahora sale entero, sin
 *   desplazamiento horizontal, y la fecha va en `<time datetime>`.
 */
import { test, expect } from "@playwright/test";
import { expectNoBlockingViolations, isolateNetwork, open, signIn } from "./helpers";
import es from "../../../messages/es.json";
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { USER_ID, FRIEND_ID } = require("./fixtures.cjs");
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { SUPABASE_URL } = require("./env.cjs");

async function mock(path: string, body?: unknown) {
  const res = await fetch(`${SUPABASE_URL}${path}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  expect(res.status).toBe(204);
}
const reset = () => mock("/__test/reset");

const MESSAGE =
  "Tienes que verla entera, sin prisa y con buen sonido: la escena del metro es de lo mejor que he visto nunca en una sala";

test.beforeEach(async ({ context, baseURL }) => {
  await isolateNetwork(context);
  await signIn(context, baseURL!);
  await reset();
});

test.afterEach(reset);

test("si no se pueden cargar, un h2 y «Reintentar» que recarga Avisos", async ({ page }) => {
  await mock("/__test/fail", { table: "notifications" });
  await open(page, "/es/notifications");

  await expect(page.getByRole("heading", { level: 2, name: es.notifications.loadError })).toBeVisible();
  const retry = page.getByRole("link", { name: es.notifications.retry });
  await expect(retry).toHaveAttribute("href", "/es/notifications");
  await expect(page.locator("main").getByRole("list")).toHaveCount(0);
  await expectNoBlockingViolations(page, "avisos error", "main");

  // Reintentar, ya sin fallo: llega la lista.
  await reset();
  await retry.click();
  await expect(page.getByRole("heading", { level: 2 })).toHaveCount(0);
  await expect(page.locator("main li").first()).toBeVisible();
});

test("a 320 px el mensaje sale entero, sin desplazamiento lateral, y la fecha va en <time>", async ({ page }) => {
  await mock("/__test/insert", {
    table: "notifications",
    row: {
      id: "00000000-0000-4000-8000-0000000000d1",
      user_id: USER_ID,
      type: "recommendation",
      payload: {
        fromUserId: FRIEND_ID,
        fromUsername: "lucia_lee",
        mediaId: "movie_603",
        mediaTitle: "Matrix",
        message: MESSAGE,
      },
      read_at: null,
      created_at: new Date(Date.now() - 3 * 86_400_000).toISOString(),
    },
  });
  await page.setViewportSize({ width: 320, height: 720 });
  await open(page, "/es/notifications");

  const msg = page.getByText(MESSAGE, { exact: false });
  await expect(msg).toBeVisible();
  // Entero: no se corta (sin `truncate`, el texto cabe en su caja).
  expect(await msg.evaluate((el) => el.scrollWidth <= el.clientWidth && getComputedStyle(el).textOverflow !== "ellipsis")).toBe(true);
  // Sin desplazamiento horizontal en la página (1.4.10).
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

  const times = page.locator("main li time");
  expect(await times.count()).toBeGreaterThan(0);
  for (const t of await times.all()) {
    const dt = await t.getAttribute("datetime");
    expect(dt && !Number.isNaN(Date.parse(dt))).toBe(true);
  }
  await expectNoBlockingViolations(page, "avisos 320", "main");
});
