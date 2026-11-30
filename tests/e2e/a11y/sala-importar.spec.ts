/**
 * Importar en «Sala» (fase 8.5 A5): `/settings/import` con la cookie de
 * prueba de `SALA_AJUSTES`. La página al llegar (vuelta a Ajustes, `h1`, las
 * cinco fuentes de siempre), reflow, el archivo que no se entiende (alerta en
 * la pantalla) y la vista previa (anunciada en la región de estado). No se
 * importa nada: el envío de lotes se contesta aquí si llegara a salir.
 */
import { test, expect, type BrowserContext } from "@playwright/test";
import { expectNoBlockingViolations, expectNoHorizontalScroll, isolateNetwork, open, signIn } from "./helpers";
import es from "../../../messages/es.json";

const PAGE = "[data-sala-import]";

async function salaCookie(context: BrowserContext, baseURL: string) {
  await context.addCookies([
    { name: "kultura_sala_prueba", value: "1", domain: new URL(baseURL).hostname, path: "/", httpOnly: true, sameSite: "Lax" },
  ]);
}

const CSV = `Date,Name,Year,Letterboxd URI,Rating
2023-01-04,Dune,2021,https://boxd.it/qMgS,4.5
2023-01-05,Película rara,1901,https://boxd.it/1Y0w,3
`;

test.beforeEach(async ({ context, baseURL }) => {
  await isolateNetwork(context);
  await signIn(context, baseURL!);
  await context.route("**/api/account/import/external", (route) => route.abort());
});

test("sin la cookie de prueba: la página de siempre, sin «Sala»", async ({ page }) => {
  test.skip(process.env.SALA_AJUSTES === "1", "con SALA_AJUSTES=1 la ven todos");
  await open(page, "/es/settings/import");
  await expect(page.locator(PAGE)).toHaveCount(0);
  await expect(page.getByRole("button", { name: es.import.chooseFile })).toBeVisible();
});

test.describe("con la cookie de prueba", () => {
  test.beforeEach(async ({ context, baseURL }) => {
    await salaCookie(context, baseURL!);
  });

  test("al llegar: vuelta a Ajustes, h1, las fuentes de siempre y axe", async ({ page }) => {
    await open(page, "/es/settings/import");
    await expect(page.locator(PAGE)).toBeVisible();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(es.import.title);
    await expect(page.getByRole("link", { name: es.settings.title })).toHaveAttribute("href", "/es/settings");
    for (const source of Object.values(es.import.sources)) {
      await expect(page.locator("summary", { hasText: source.name })).toBeVisible();
    }
    await expect(page.locator("[data-sala-import-status]")).toHaveAttribute("role", "status");
    await expectNoBlockingViolations(page, "Importar con «Sala»");
  });

  for (const width of [320, 375]) {
    test(`reflow a ${width} px; «← Ajustes» no queda bajo la cabecera`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      await open(page, "/es/settings/import");
      await expect(page.locator(PAGE)).toBeVisible();
      await expectNoHorizontalScroll(page, width);
      const back = page.getByRole("link", { name: es.settings.title });
      const { linkTop, headerBottom } = await back.evaluate((a) => ({
        linkTop: a.getBoundingClientRect().top,
        headerBottom: document.querySelector("header")?.getBoundingClientRect().bottom ?? 0,
      }));
      expect(linkTop).toBeGreaterThanOrEqual(headerBottom);
    });
  }

  test("un archivo que no se entiende: alerta en la pantalla", async ({ page }) => {
    await open(page, "/es/settings/import");
    await page.locator('input[type="file"]').setInputFiles({ name: "cosas.csv", mimeType: "text/csv", buffer: Buffer.from("foo,bar\n1,2\n") });
    await expect(page.locator('[data-sala-import-notice="file"]')).toContainText("No reconocemos este archivo");
    await expect(page.getByRole("button", { name: es.import.chooseFile })).toBeVisible();
  });

  test("vista previa: se anuncia, se ve lo reconocido y axe", async ({ page }) => {
    await open(page, "/es/settings/import");
    await page.locator('input[type="file"]').setInputFiles({ name: "ratings.csv", mimeType: "text/csv", buffer: Buffer.from(CSV) });
    await expect(page.locator("[data-sala-import-status]")).toHaveText("Letterboxd: 2 títulos");
    await expect(page.getByRole("heading", { level: 2, name: "Letterboxd: 2 títulos" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Importar 2 títulos" })).toBeVisible();
    await expectNoBlockingViolations(page, "Importar con «Sala»: vista previa");
  });

  test("la página de Ajustes enlaza aquí", async ({ page }) => {
    await open(page, "/es/settings");
    await page.getByRole("link", { name: es.settings.sala.importOtherApps }).click();
    await expect(page.locator(PAGE)).toBeVisible();
  });
});
