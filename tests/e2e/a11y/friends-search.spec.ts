/**
 * Fase 8.5 AM0a · Buscar en Amigos respeta los bloqueos: con un bloqueo en
 * cualquier sentido entre quien busca y otra persona, esa persona no sale
 * (como `/u`, #320). Va fuera de bandera: es la pantalla de hoy.
 *
 * Datos (`fixtures.cjs`): `a11y_tester` (quien busca) ha bloqueado a
 * `bruno_bloqueado`, y `olga_bloquea` le ha bloqueado a él. `marta_amiga` es
 * su amiga, sin bloqueo. `has_block_with` del Supabase simulado mira la tabla
 * `blocks` en los dos sentidos, como la función de la base.
 */
import { test, expect, type Page } from "@playwright/test";
import { expectNoBlockingViolations, isolateNetwork, open, signIn } from "./helpers";
import es from "../../../messages/es.json";

const SEARCH_LABEL = es.friends.searchPlaceholder;

async function search(page: Page, q: string) {
  await page.getByPlaceholder(SEARCH_LABEL).fill(q);
  const answer = page.waitForResponse((r) => r.url().includes("/api/users/search"));
  await page.getByRole("button", { name: es.friends.search, exact: true }).click();
  await answer;
}

test.beforeEach(async ({ context, baseURL }) => {
  await isolateNetwork(context);
  await signIn(context, baseURL!);
});

test("la API no devuelve a quien tiene un bloqueo con quien busca, en ningún sentido", async ({ page }) => {
  // «ga»: marta_amiga (sin bloqueo) y olga_bloquea (te ha bloqueado).
  const ga = await page.request.get("/api/users/search?q=ga");
  expect(ga.status()).toBe(200);
  const names = ((await ga.json()) as { data: { username: string }[] }).data.map((u) => u.username);
  expect(names).toContain("marta_amiga");
  expect(names).not.toContain("olga_bloquea");

  // «bloq»: los dos con bloqueo (uno en cada sentido) y nadie más.
  const bloq = await page.request.get("/api/users/search?q=bloq");
  expect(await bloq.json()).toEqual({ data: [] });
});

test("en /friends, quien te ha bloqueado y quien has bloqueado no salen al buscar", async ({ page }) => {
  await open(page, "/es/friends");
  const main = page.locator("main");

  // Tu amiga sale; quien te bloqueó, no (en ningún sitio de la página).
  await search(page, "ga");
  await expect(main.getByRole("link", { name: "olga_bloquea" })).toHaveCount(0);
  // marta_amiga: en «Mis amigos» y en los resultados.
  await expect(main.getByRole("link", { name: "marta_amiga" })).toHaveCount(2);

  // Quien has bloqueado solo sale en «Usuarios bloqueados», no en los resultados.
  await search(page, "bloq");
  await expect(main.getByText(es.friends.noUserFound)).toBeVisible();
  const blocked = page.getByRole("region", { name: es.moderation.blockedListTitle });
  await expect(blocked.getByRole("link", { name: "bruno_bloqueado" })).toBeVisible();
  await expect(main.getByRole("link", { name: "bruno_bloqueado" })).toHaveCount(1);

  await expectNoBlockingViolations(page, "/es/friends con búsqueda");
});
