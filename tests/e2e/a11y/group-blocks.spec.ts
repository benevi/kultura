/**
 * Bloqueos dentro de un grupo (fase 8.5 G0d, fuera de bandera).
 *
 * Con un bloqueo en cualquier sentido no se ven las publicaciones ni el
 * nombre de esa persona en el grupo; el dueño sigue viendo a todos en
 * «Miembros» para poder expulsar. El número de miembros cuenta a todos.
 *
 * Datos del simulado (`fixtures.cjs`): `bruno_bloqueado` (el usuario le
 * bloqueó) y `olga_bloquea` (ella bloqueó al usuario) son miembros y han
 * publicado en «Club de lectura» (el usuario es miembro) y en «Club de cine»
 * (el usuario es el dueño). `olga_bloquea` también le invitó a un grupo.
 */
import { test, expect } from "@playwright/test";
import { expectNoBlockingViolations, expectNoHorizontalScroll, isolateNetwork, open, signIn } from "./helpers";
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { MEMBER_GROUP_ID, GROUP_ID } = require("./fixtures.cjs");

const BLOCKED = ["bruno_bloqueado", "olga_bloquea"];

test.beforeEach(async ({ context, baseURL }) => {
  await isolateNetwork(context);
  await signIn(context, baseURL!);
});

test("como miembro: ni sus publicaciones ni su nombre; el número cuenta a todos", async ({ page }, info) => {
  await open(page, `/es/groups/${MEMBER_GROUP_ID}`);
  const main = page.locator("main");
  await expect(main.getByText("Este mes, Rayuela.")).toBeVisible();
  for (const name of BLOCKED) await expect(main.getByText(name)).toHaveCount(0);
  await expect(main.getByText(/Publicación de (bruno|olga)/)).toHaveCount(0);
  await expect(main.getByText("lucia_lee").first()).toBeVisible();
  await expect(main.getByText("4 miembros")).toBeVisible();
  await expectNoBlockingViolations(page, "Grupo con miembros bloqueados");
  await expectNoHorizontalScroll(page, info.project.use.viewport!.width);
});

test("como dueño: los ve en «Miembros» (puede expulsar), pero no sus publicaciones", async ({ page }) => {
  await open(page, `/es/groups/${GROUP_ID}`);
  const main = page.locator("main");
  // Con «Sala» (G5) el nombre va con @.
  const sala = process.env.SALA_GRUPOS === "1";
  for (const name of BLOCKED) {
    const shown = sala ? `@${name}` : name;
    await expect(main.getByText(shown, { exact: true })).toBeVisible();
    await expect(main.getByRole("button", { name: `Expulsar a ${shown}` })).toBeVisible();
  }
  await expect(main.getByText(/Publicación de (bruno|olga)/)).toHaveCount(0);
  await expectNoBlockingViolations(page, "Grupo propio con miembros bloqueados");
});

test("Avisos: la invitación de alguien con bloqueo no sale", async ({ page }) => {
  await open(page, "/es/notifications");
  await expect(page.getByText("Club privado")).toBeVisible();
  await expect(page.getByText("Club de olga")).toHaveCount(0);
  await expect(page.getByText("olga_bloquea")).toHaveCount(0);
});
