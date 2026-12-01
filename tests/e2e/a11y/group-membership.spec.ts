/**
 * «Unirse» y «Salir del grupo» en el detalle del grupo (fase 8.5 G0c, fuera
 * de bandera).
 *
 * Antes `POST /join` alternaba (una página desfasada sacaba a quien pulsaba
 * «Unirse»), salir no pedía confirmación y salir de un privado acababa en un
 * 404. Ahora la acción va explícita, salir se confirma y, en un privado, se
 * vuelve a /groups.
 *
 * Datos del simulado (`fixtures.cjs`): «Club de lectura» (público, el usuario
 * es miembro), «Club de series» (público, no lo es) y «Club secreto» (privado,
 * es miembro). `POST /join` se contesta aquí: se mira qué se envía y qué se
 * dice (el simulado no cambia sus datos).
 */
import { test, expect, type Page } from "@playwright/test";
import { expectNoBlockingViolations, expectNoHorizontalScroll, isolateNetwork, open, signIn } from "./helpers";
import es from "../../../messages/es.json";
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { MEMBER_GROUP_ID, OPEN_GROUP_ID, SECRET_GROUP_ID } = require("./fixtures.cjs");
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { SUPABASE_URL } = require("./env.cjs");

/** Membresías del simulado como al arrancar (el borrado de salir sí tiene efecto). */
async function resetMemberships() {
  const res = await fetch(`${SUPABASE_URL}/__test/reset`, { method: "POST" });
  expect(res.status).toBe(204);
}

const t = es.groups;
const named = (template: string, name: string) => template.replace("{name}", name);

/** La confirmación de salir: en línea hoy; con `SALA_GRUPOS=1`, la de «Sala» (`SalaConfirmDialog`). */
const leaveConfirm = (page: Page, name: string) =>
  page.getByRole(process.env.SALA_GRUPOS === "1" ? "alertdialog" : "group", { name: named(t.leaveConfirmTitle, name) });

/** Contesta `POST /join` y guarda los cuerpos enviados. */
async function fakeJoinApi(page: Page, groupId: string, status = 200, payload: unknown = { data: { joined: false } }) {
  const sent: unknown[] = [];
  await page.route(`**/api/groups/${groupId}/join`, async (route) => {
    sent.push(route.request().postDataJSON());
    await route.fulfill({ status, contentType: "application/json", body: JSON.stringify(payload) });
  });
  return sent;
}

test.beforeEach(async ({ context, baseURL }) => {
  await isolateNetwork(context);
  await signIn(context, baseURL!);
});

test("un id que no es uuid pinta «Página no encontrada» (antes, página de error)", async ({ page }) => {
  // Con la base real, el id no válido hacía fallar la consulta (22P02). El
  // `loading.tsx` de (app) ya ha mandado el 200 al llegar aquí: se mira la
  // página, no el código.
  await open(page, "/es/groups/no-es-un-id");
  await expect(page.getByRole("heading", { name: es.errors.notFoundTitle })).toBeVisible();
});

test("«Unirse» en un público: manda action=join y lo anuncia", async ({ page }, info) => {
  const sent = await fakeJoinApi(page, OPEN_GROUP_ID, 201, { data: { joined: true } });
  await open(page, `/es/groups/${OPEN_GROUP_ID}`);
  const join = page.getByRole("button", { name: t.joinGroup, exact: true });
  await expect(join).toBeVisible();
  await expectNoBlockingViolations(page, "Grupo público sin ser miembro");
  await expectNoHorizontalScroll(page, info.project.use.viewport!.width);

  await join.click();
  await expect(page.getByRole("status").filter({ hasText: named(t.joinedNamed, "Club de series") })).toBeAttached();
  expect(sent).toEqual([{ action: "join" }]);
});

test("«Salir del grupo» pide confirmación; Cancelar devuelve el foco sin llamar a la API", async ({ page }, info) => {
  const sent = await fakeJoinApi(page, MEMBER_GROUP_ID);
  await open(page, `/es/groups/${MEMBER_GROUP_ID}`);
  const leave = page.getByRole("button", { name: t.leaveGroup, exact: true });
  await leave.focus();
  await page.keyboard.press("Enter");

  const confirm = leaveConfirm(page, "Club de lectura");
  await expect(confirm).toContainText(t.leaveConfirmBodyPublic);
  await expect(confirm.getByRole("button", { name: t.leaveCancel })).toBeFocused();
  await expectNoBlockingViolations(page, "Confirmar salir de un grupo público");
  await expectNoHorizontalScroll(page, info.project.use.viewport!.width);

  await page.keyboard.press("Escape");
  await expect(confirm).toHaveCount(0);
  await expect(leave).toBeFocused();
  expect(sent).toEqual([]);
});

test("salir de un público: action=leave, lo anuncia y se queda en la página", async ({ page }) => {
  const sent = await fakeJoinApi(page, MEMBER_GROUP_ID);
  await open(page, `/es/groups/${MEMBER_GROUP_ID}`);
  await page.getByRole("button", { name: t.leaveGroup, exact: true }).click();
  const confirm = leaveConfirm(page, "Club de lectura");
  await confirm.getByRole("button", { name: t.leaveGroup }).click();

  await expect(page.getByRole("status").filter({ hasText: named(t.leftNamed, "Club de lectura") })).toBeAttached();
  await expect(confirm).toHaveCount(0);
  expect(sent).toEqual([{ action: "leave" }]);
  await expect(page).toHaveURL(new RegExp(`/groups/${MEMBER_GROUP_ID}`));
});

test("salir de un privado avisa de la invitación y vuelve a /groups", async ({ page }, info) => {
  const sent = await fakeJoinApi(page, SECRET_GROUP_ID);
  await open(page, `/es/groups/${SECRET_GROUP_ID}`);
  await page.getByRole("button", { name: t.leaveGroup, exact: true }).click();
  const confirm = leaveConfirm(page, "Club secreto");
  await expect(confirm).toContainText(t.leaveConfirmBodyPrivate);
  await expectNoHorizontalScroll(page, info.project.use.viewport!.width);
  await confirm.getByRole("button", { name: t.leaveGroup }).click();

  await page.waitForURL(/\/es\/groups$/);
  await expect(page.getByText(named(t.leftNamed, "Club secreto"))).toBeVisible();
  expect(sent).toEqual([{ action: "leave" }]);
});

test("salir de un privado de verdad: /groups ya no lo lista (sin caché vieja del router)", async ({ page }) => {
  test.skip(process.env.SALA_GRUPOS === "1", "mira la lista de /groups de hoy; con «Sala» lo cubre sala-grupo-detalle.spec.ts");
  // Sin simular la API: la ruta borra la fila en el simulado. Se entra en el
  // grupo desde /groups con navegación de cliente, para que el router tenga
  // /groups en memoria al volver.
  await resetMemberships();
  try {
    await open(page, "/es/groups");
    const tab = page.getByRole("button", { name: /Mis grupos/ });
    await expect(tab).toContainText("3");
    await page.getByRole("link", { name: /Club secreto/ }).click();
    await page.waitForURL(new RegExp(`/groups/${SECRET_GROUP_ID}`));
    await page.getByRole("button", { name: t.leaveGroup, exact: true }).click();
    const confirm = leaveConfirm(page, "Club secreto");
    await confirm.getByRole("button", { name: t.leaveGroup }).click();

    await page.waitForURL(/\/es\/groups$/);
    await expect(page.getByText(named(t.leftNamed, "Club secreto"))).toBeVisible();
    await expect(page.getByRole("link", { name: /Club secreto/ })).toHaveCount(0);
    await expect(tab).toContainText("2");
    await expect(page.getByRole("link", { name: /Club de lectura/ })).toBeVisible();
  } finally {
    await resetMemberships();
  }
});

test("si salir falla, el error sale en la confirmación y se puede reintentar", async ({ page }) => {
  await fakeJoinApi(page, MEMBER_GROUP_ID, 500, { error: { code: "internal" } });
  await open(page, `/es/groups/${MEMBER_GROUP_ID}`);
  await page.getByRole("button", { name: t.leaveGroup, exact: true }).click();
  const confirm = leaveConfirm(page, "Club de lectura");
  const confirmLeave = confirm.getByRole("button", { name: t.leaveGroup });
  await confirmLeave.click();
  await expect(confirm.getByRole("alert")).toHaveText(t.leaveGroupError);
  await expect(confirmLeave).toBeEnabled();
  await expectNoBlockingViolations(page, "Error al salir de un grupo");
});
