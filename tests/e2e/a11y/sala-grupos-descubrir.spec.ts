/**
 * Descubrir grupos con «Sala» (fase 8.5 G2, `/groups?ver=descubrir`): la
 * búsqueda con etiqueta dentro de un `search`, los filtros como radios (una
 * parada por grupo, flechas), lo que pasa en una región `status` que también
 * se ve, un error con «Reintentar» (B8) y «Cargar más» que lleva el foco al
 * primer grupo nuevo. Cada grupo: el nombre como único enlace y, aparte,
 * miembros y «ya eres miembro». La red arranca con `SALA_GRUPOS=prueba`
 * (`env.cjs`) y este spec entra con la cookie de prueba.
 *
 * Datos del simulado (`discover_groups`): públicos «Club de lectura» (4
 * miembros, el usuario es miembro), «Club de cine» (3, suyo) y «Club de
 * series» (1, no es miembro). «Club secreto» es privado: no sale.
 */
import { test, expect, type BrowserContext, type Page } from "@playwright/test";
import { expectNoBlockingViolations, expectNoHorizontalScroll, isolateNetwork, open, signIn, walkTab } from "./helpers";
import es from "../../../messages/es.json";

const DISCOVER = "[data-sala-discover-groups]";
const STATUS = "[data-sala-discover-status]";
const t = es.groups;
const tf = es.filters;
const count = (n: number) => (n === 1 ? "1 grupo" : `${n} grupos`);

async function salaCookie(context: BrowserContext, baseURL: string) {
  await context.addCookies([
    { name: "kultura_sala_prueba", value: "1", domain: new URL(baseURL).hostname, path: "/", httpOnly: true, sameSite: "Lax" },
  ]);
}

async function openDiscover(page: Page) {
  await open(page, "/es/groups?ver=descubrir");
  await expect(page.locator(DISCOVER)).toBeVisible();
  await expect(page.locator(STATUS)).not.toHaveText(t.sala.searching);
}

const results = (page: Page) => page.getByRole("list", { name: t.sala.discoverTitle });
const names = (page: Page) => results(page).getByRole("link").allTextContents();

function card(i: number) {
  return {
    id: `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`,
    ownerId: "00000000-0000-4000-8000-000000000002",
    name: `Grupo ${String(i).padStart(2, "0")}`,
    description: null,
    coverColor: "#123456",
    icon: null,
    createdAt: "2026-11-01T10:00:00.000Z",
    memberCount: 2,
    isMember: false,
  };
}

test.beforeEach(async ({ context, baseURL }) => {
  await isolateNetwork(context);
  await signIn(context, baseURL!);
});

test.describe("sin la cookie de prueba", () => {
  test.skip(process.env.SALA_GRUPOS === "1", "con SALA_GRUPOS=1 la ven todos");

  test("Descubrir de hoy, sin «Sala»", async ({ page }) => {
    await open(page, "/es/groups?ver=descubrir");
    await expect(page.locator("[data-sala-groups]")).toHaveCount(0);
    await expect(page.locator(DISCOVER)).toHaveCount(0);
    await expectNoBlockingViolations(page, "Descubrir de hoy");
  });
});

test.describe("con la cookie de prueba", () => {
  test.beforeEach(async ({ context, baseURL }) => {
    await salaCookie(context, baseURL!);
  });

  test("búsqueda con etiqueta, filtros con nombre, resultados con su estado y axe sin bloqueos", async ({ page }) => {
    await openDiscover(page);
    const search = page.getByRole("search");
    await expect(search.getByRole("searchbox", { name: t.sala.searchLabel })).toBeVisible();
    await expect(search.getByRole("radiogroup", { name: tf.scope }).or(search.getByRole("group", { name: tf.scope }))).toBeVisible();
    await expect(search.getByRole("radio", { name: tf.all }).first()).toBeChecked();

    await expect(page.locator(STATUS)).toHaveAttribute("role", "status");
    await expect(page.locator(STATUS)).toHaveText(count(3));
    // Más miembros primero; el privado no sale. Un enlace por grupo.
    expect(await names(page)).toEqual(["Club de lectura", "Club de cine", "Club de series"]);
    const items = results(page).getByRole("listitem");
    await expect(items.nth(0)).toContainText("4 miembros");
    await expect(items.nth(0)).toContainText(t.sala.memberNote);
    await expect(items.nth(2)).not.toContainText(t.sala.memberNote);
    await expect(results(page).getByRole("link", { name: "Club de lectura", exact: true })).toHaveAttribute("href", /\/es\/groups\/.+/);
    await expectNoBlockingViolations(page, "Descubrir con «Sala»");
  });

  test("buscar por nombre y sin resultados: lo dice el estado", async ({ page }) => {
    await openDiscover(page);
    const box = page.getByRole("searchbox", { name: t.sala.searchLabel });
    await box.fill("lect");
    await expect(page.locator(STATUS)).toHaveText(count(1));
    expect(await names(page)).toEqual(["Club de lectura"]);
    await box.fill("zzz");
    await expect(page.locator(STATUS)).toHaveText(t.sala.noResultsQuery);
    await expect(results(page)).toHaveCount(0);
    await expectNoBlockingViolations(page, "Descubrir sin resultados");
  });

  test("filtros con el teclado: las flechas cambian de opción y la búsqueda sigue", async ({ page }) => {
    await openDiscover(page);
    const all = page.getByRole("radio", { name: tf.all }).first();
    await all.focus();
    await page.keyboard.press("ArrowRight");
    await expect(page.getByRole("radio", { name: tf.scopeMember })).toBeChecked();
    await expect.poll(() => names(page)).toEqual(["Club de lectura", "Club de cine"]);
    await page.keyboard.press("ArrowRight");
    await expect(page.getByRole("radio", { name: tf.scopeNonMember })).toBeChecked();
    await expect.poll(() => names(page)).toEqual(["Club de series"]);
    await page.getByRole("radio", { name: tf.size_11_50 }).check();
    await expect(page.locator(STATUS)).toHaveText(t.sala.noResults);
  });

  test("si falla, aviso con «Reintentar» (no «ningún grupo») y al reintentar salen", async ({ page }) => {
    let fail = true;
    await page.route("**/api/groups/discover**", async (route) => {
      if (!fail) return route.fallback();
      await route.fulfill({ status: 500, contentType: "application/json", body: JSON.stringify({ error: { code: "internal", message: "boom" } }) });
    });
    await open(page, "/es/groups?ver=descubrir");
    await expect(page.getByRole("alert").filter({ hasText: t.sala.discoverError })).toBeVisible();
    await expect(page.locator(STATUS)).not.toContainText(t.sala.noResults);
    await expectNoBlockingViolations(page, "Descubrir con error");
    fail = false;
    await page.getByRole("button", { name: es.errors.tryAgain }).click();
    await expect.poll(() => names(page)).toEqual(["Club de lectura", "Club de cine", "Club de series"]);
    await expect(page.getByRole("alert").filter({ hasText: t.sala.discoverError })).toHaveCount(0);
  });

  test("«Cargar más» trae la página siguiente y lleva el foco al primer grupo nuevo", async ({ page }) => {
    await page.route("**/api/groups/discover**", async (route) => {
      const offset = Number(new URL(route.request().url()).searchParams.get("offset"));
      const data = offset === 0 ? Array.from({ length: 50 }, (_, i) => card(i + 1)) : [card(51), card(52)];
      await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ data }) });
    });
    await openDiscover(page);
    await expect(results(page).getByRole("listitem")).toHaveCount(50);
    await page.getByRole("button", { name: t.loadMore }).click();
    await expect(results(page).getByRole("listitem")).toHaveCount(52);
    await expect(results(page).getByRole("link", { name: "Grupo 51" })).toBeFocused();
    await expect(page.getByRole("button", { name: t.loadMore })).toHaveCount(0);
  });

  for (const width of [320, 375]) {
    test(`reflow a ${width} px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      await openDiscover(page);
      await expectNoHorizontalScroll(page, width);
    });
  }

  for (const width of [375, 1440]) {
    test(`teclado a ${width} px: búsqueda, filtros y grupos se alcanzan y se ven`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await openDiscover(page);
      const stops = await walkTab(page, 60);
      for (const name of ["Club de lectura", "Club de cine", "Club de series"]) {
        expect(stops.some((s) => s.name.includes(name)), `parada en «${name}»`).toBe(true);
      }
      // `walkTab` nombra por el texto: los campos salen sin nombre. La
      // búsqueda y una parada por grupo de radios (solo el elegido): tres.
      expect(stops.filter((s) => s.tag === "input"), "búsqueda + un radio por grupo").toHaveLength(3);
      const hidden = stops.filter((s) => !s.visible || !s.indicator);
      expect(hidden, "paradas sin foco visible").toEqual([]);
    });
  }
});
