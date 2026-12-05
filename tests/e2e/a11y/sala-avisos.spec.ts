/**
 * Avisos en «Sala» (fase 8.5 Av1, bandera SALA_AVISOS en «prueba»).
 *
 * - Armazón (A11): `h1`, «Nuevos (N)» con lo que estaba sin leer y después
 *   un grupo por día; cada grupo con su `h2` y una lista que lo lleva de
 *   nombre. Las filas son aún las de hoy (Av2).
 * - Error: `SalaBlockState` con `h2` y «Reintentar», que recarga la página.
 *   El fallo lo provoca el simulado (`/__test/fail`): la lista se lee en el
 *   servidor, donde `page.route` no llega.
 * - Vacío: `SalaBlockState` con `h2` y enlace a Amigos (con una persona del
 *   calendario, que no tiene avisos).
 * - Sin la cookie de prueba, la página de hoy.
 */
import { test, expect, type BrowserContext, type Page } from "@playwright/test";
import { expectNoBlockingViolations, expectNoHorizontalScroll, isolateNetwork, open } from "./helpers";
import es from "../../../messages/es.json";
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { sessionCookie } = require("./session.cjs");
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { SUPABASE_URL } = require("./env.cjs");
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { USER_ID, FRIEND_ID, GROUP_INVITATION_ID } = require("./fixtures.cjs");
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { CAL_USERS } = require("./calendar-fixtures.cjs");

const MAIN = "main[data-sala-notifications]";
const t = es.notifications;
// El día de los avisos de las fixtures (fixtures.cjs).
const FIXTURES_DAY = "2026-10-01T10:00:00.000Z";

/** La etiqueta de un día que no es hoy ni ayer, como en la página: día de Madrid, año si no es este. */
function dayLabel(date: Date): string {
  const zone = "Europe/Madrid";
  const year = (d: Date) => new Intl.DateTimeFormat("en-US", { timeZone: zone, year: "numeric" }).format(d);
  const sameYear = year(date) === year(new Date());
  return new Intl.DateTimeFormat("es", { day: "numeric", month: "long", ...(sameYear ? {} : { year: "numeric" }), timeZone: zone }).format(date);
}

async function mock(path: string, body?: unknown) {
  const res = await fetch(`${SUPABASE_URL}${path}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  expect(res.status).toBe(204);
}
const reset = () => mock("/__test/reset");

async function signInAs(context: BrowserContext, baseURL: string, id: string, sala = true) {
  const host = new URL(baseURL).hostname;
  await context.addCookies([sessionCookie(SUPABASE_URL, host, id)]);
  if (sala) {
    await context.addCookies([{ name: "kultura_sala_prueba", value: "1", domain: host, path: "/", httpOnly: true, sameSite: "Lax" }]);
  }
}

/**
 * Abre Avisos y espera a que haya un solo `main` de «Sala»: con el streaming
 * de Next (y el `refresh` de la campana), la versión nueva llega un momento
 * en un `div hidden` junto a la visible.
 */
async function openAvisos(page: Page) {
  await open(page, "/es/notifications");
  await expect(page.locator(MAIN)).toHaveCount(1);
}

/** Cada lista de `main` se llama como el `h2` de su grupo. */
async function listsNamedByHeadings(page: Page) {
  const headings = await page.locator(`${MAIN} h2`).allTextContents();
  const names = await page.locator(`${MAIN} ul[role="list"]`).evaluateAll((uls) =>
    uls.map((ul) => document.getElementById(ul.getAttribute("aria-labelledby") ?? "")?.textContent ?? null),
  );
  expect(names).toEqual(headings);
  return headings;
}

test.beforeEach(async ({ context }) => {
  await isolateNetwork(context);
  await reset();
});
test.afterEach(reset);

test("«Nuevos (N)» arriba y un grupo por día, con h2 y listas con nombre", async ({ page, context, baseURL }) => {
  await signInAs(context, baseURL!, USER_ID);
  const threeDaysAgo = new Date(Date.now() - 3 * 86_400_000);
  // Uno sin leer (ahora) y uno leído de hace tres días.
  await mock("/__test/insert", {
    table: "notifications",
    row: {
      id: "00000000-0000-4000-8000-0000000000e1",
      user_id: USER_ID,
      type: "recommendation",
      payload: { fromUserId: FRIEND_ID, fromUsername: "lucia_lee", mediaId: "movie_603", mediaTitle: "Matrix", message: "Tienes que verla" },
      read_at: null,
      created_at: new Date().toISOString(),
    },
  });
  await mock("/__test/insert", {
    table: "notifications",
    row: {
      id: "00000000-0000-4000-8000-0000000000e2",
      user_id: USER_ID,
      type: "invite_accepted",
      payload: { fromUserId: FRIEND_ID, fromUsername: "lucia_lee" },
      read_at: new Date(Date.now() - 2 * 86_400_000).toISOString(),
      created_at: threeDaysAgo.toISOString(),
    },
  });
  await openAvisos(page);
  await expect(page.locator(MAIN)).toBeVisible();

  await expect(page.getByRole("heading", { level: 1, name: t.title })).toBeVisible();
  const headings = await listsNamedByHeadings(page);
  expect(headings[0]).toBe(t.salaNew.replace("{count}", "1"));
  // Después, por día (el de Madrid): el leído de hace tres días y los de las
  // fixtures (leídos, del 1 de octubre de 2026).
  expect(headings.slice(1)).toEqual([dayLabel(threeDaysAgo), dayLabel(new Date(FIXTURES_DAY))]);
  await expect(page.getByRole("list", { name: headings[1] })).toContainText("lucia_lee");
  await expect(page.getByRole("list", { name: headings[0] }).getByRole("listitem")).toHaveCount(1);
  await expect(page.getByRole("list", { name: headings[0] })).toContainText("Matrix");

  await expectNoBlockingViolations(page, "avisos sala", "main");
  await page.emulateMedia({ colorScheme: "dark" });
  await expectNoBlockingViolations(page, "avisos sala oscuro", "main");
});

test("a 320 px, sin desplazamiento lateral", async ({ page, context, baseURL }) => {
  await signInAs(context, baseURL!, USER_ID);
  await mock("/__test/insert", {
    table: "notifications",
    row: {
      id: "00000000-0000-4000-8000-0000000000e3",
      user_id: USER_ID,
      type: "recommendation",
      payload: {
        fromUserId: FRIEND_ID,
        fromUsername: "lucia_lee",
        mediaId: "anime_52991",
        mediaTitle: "葬送のフリーレン葬送のフリーレン葬送のフリーレン",
        message: "Tienesqueverlaentera".repeat(6),
      },
      read_at: null,
      created_at: new Date().toISOString(),
    },
  });
  // Como en el resto de specs: la página se abre ya a 320 (no se redimensiona una cargada a 1440).
  await page.setViewportSize({ width: 320, height: 720 });
  await openAvisos(page);
  await expect(page.locator(`${MAIN} ul[role="list"]`).first()).toBeVisible();
  await expectNoHorizontalScroll(page, 320);
});

test("si no se pueden cargar: SalaBlockState con h2 y «Reintentar» que recarga Avisos", async ({ page, context, baseURL }) => {
  await signInAs(context, baseURL!, USER_ID);
  await mock("/__test/fail", { table: "notifications" });
  await openAvisos(page);

  const block = page.locator(`${MAIN} [data-sala-block-state="error"]`);
  await expect(block.getByRole("heading", { level: 2, name: t.loadError })).toBeVisible();
  const retry = block.getByRole("link", { name: t.retry });
  await expect(retry).toHaveAttribute("href", "/es/notifications");
  await expect(page.locator(MAIN).getByRole("list")).toHaveCount(0);
  await expectNoBlockingViolations(page, "avisos sala error", "main");

  await reset();
  await retry.click();
  await expect(page.locator(`${MAIN} ul[role="list"]`).first()).toBeVisible();
});

test("sin avisos: SalaBlockState con h2 y enlace a Amigos", async ({ page, context, baseURL }) => {
  await signInAs(context, baseURL!, CAL_USERS.eventos.id);
  await openAvisos(page);

  const block = page.locator(`${MAIN} [data-sala-block-state="neutral"]`);
  await expect(block.getByRole("heading", { level: 2, name: t.noNotifications })).toBeVisible();
  await expect(block.getByRole("link", { name: es.chat.sala.goToFriends })).toHaveAttribute("href", "/es/friends");
  await expectNoBlockingViolations(page, "avisos sala vacío", "main");
});

test("sin la cookie de prueba, Avisos de hoy", async ({ page, context, baseURL }) => {
  await signInAs(context, baseURL!, USER_ID, false);
  await open(page, "/es/notifications");
  await expect(page.locator("main li").first()).toBeVisible();
  await expect(page.locator(MAIN)).toHaveCount(0);
  await expect(page.locator("main h2")).toHaveCount(0);
});

// ---- Av2: las filas ----

const GROUP = "Club privado";
const named = (template: string) => template.replace("{group}", GROUP);

/** Contesta la invitación del simulado con `status`; el simulado no cambia sus datos. */
async function fakeInvitationApi(page: Page, status = 200, error?: { code: string }) {
  const sent: string[] = [];
  await page.route(`**/api/groups/invitations/${GROUP_INVITATION_ID}`, async (route) => {
    sent.push(route.request().method());
    await route.fulfill({ status, contentType: "application/json", body: JSON.stringify(status < 400 ? { data: null } : { error }) });
  });
  return sent;
}

test("cada fila: `time[datetime]`, la persona enlazada y el título con su `lang` (A15, A16)", async ({ page, context, baseURL }) => {
  await signInAs(context, baseURL!, USER_ID);
  await mock("/__test/insert", {
    table: "notifications",
    row: {
      id: "00000000-0000-4000-8000-0000000000e4",
      user_id: USER_ID,
      type: "recommendation",
      payload: { fromUserId: FRIEND_ID, fromUsername: "lucia_lee", mediaId: "anime_52991", mediaTitle: "葬送のフリーレン", message: "見て" },
      read_at: null,
      created_at: new Date().toISOString(),
    },
  });
  await openAvisos(page);
  const rows = page.locator(`${MAIN} li[data-sala-notification]`);
  // El insertado y la invitación de las fixtures (la de quien tiene un bloqueo no sale, G0d).
  const count = 2;
  await expect(rows).toHaveCount(count);
  await expect(page.locator(`${MAIN} li[data-sala-notification] time[datetime]`)).toHaveCount(count);
  const datetimes = await page.locator(`${MAIN} time[datetime]`).evaluateAll((ts) => ts.map((x) => x.getAttribute("datetime")));
  for (const d of datetimes) expect(Number.isNaN(Date.parse(d!))).toBe(false);

  const nuevo = page.getByRole("list", { name: t.salaNew.replace("{count}", "1") }).getByRole("listitem");
  await expect(nuevo.getByRole("link", { name: "葬送のフリーレン" })).toHaveAttribute("lang", "ja");
  await expect(nuevo.locator('[lang="ja"]', { hasText: "見て" })).toHaveCount(1);
  // «Nuevo» va delante de lo que se lee, no solo en el color.
  await expect(nuevo.locator("p").first()).toContainText(t.sala.new);
  await expect(nuevo).toHaveAttribute("data-unread", "");
  await expectNoBlockingViolations(page, "avisos sala filas", "main");
});

test("Aceptar: el resultado recibe el foco y se lee una vez (sin role)", async ({ page, context, baseURL }) => {
  await signInAs(context, baseURL!, USER_ID);
  const sent = await fakeInvitationApi(page);
  await openAvisos(page);
  const accept = page.getByRole("button", { name: named(t.acceptInvite) });
  await accept.focus();
  await page.keyboard.press("Enter");
  const outcome = page.locator('[data-sala-invite-outcome="accepted"]');
  await expect(outcome).toBeFocused();
  await expect(outcome).toContainText(named(t.inviteAcceptedNamed));
  await expect(outcome).not.toHaveAttribute("role");
  await expect(outcome.locator("[role]")).toHaveCount(0);
  await expect(page.getByRole("button", { name: named(t.acceptInvite) })).toHaveCount(0);
  expect(sent).toEqual(["PATCH"]);
  await expectNoBlockingViolations(page, "avisos sala aceptada", "main");
});

test("un 500 al aceptar: aviso de error y el foco sigue en «Aceptar»", async ({ page, context, baseURL }) => {
  await signInAs(context, baseURL!, USER_ID);
  await fakeInvitationApi(page, 500, { code: "internal" });
  await openAvisos(page);
  const accept = page.getByRole("button", { name: named(t.acceptInvite) });
  await accept.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("alert").filter({ hasText: t.inviteActionError })).toBeVisible();
  await expect(accept).toBeFocused();
  await expect(accept).not.toHaveAttribute("aria-disabled", "true");
  await expectNoBlockingViolations(page, "avisos sala error al aceptar", "main");
});

