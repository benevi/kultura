/**
 * Fase 8.5 Cal0a · Calendario con los proveedores caídos (el simulado no deja
 * salir a la red: AniList y RAWG responden 503). Ningún título se ha podido
 * consultar: es un fallo, con su `h2` y «Reintentar», y no «Nada a la vista».
 */
import { test, expect } from "@playwright/test";
import { expectNoBlockingViolations, expectNoHorizontalScroll, isolateNetwork, open, signIn, walkTab } from "./helpers";

test.beforeEach(async ({ context, baseURL }) => {
  await isolateNetwork(context);
  await signIn(context, baseURL!);
});

test("proveedores caídos: fallo con h2 y «Reintentar», sin vacío ni promo", async ({ page }) => {
  await open(page, "/es/calendar?type=game");
  const main = page.locator("main");
  await expect(main.getByRole("heading", { level: 1, name: "Calendario" })).toBeVisible();
  await expect(main.getByRole("heading", { level: 2, name: "No hemos podido consultar las fechas" })).toBeVisible();
  await expect(main.getByText("Puede ser algo pasajero: reintenta ahora o en unos minutos.")).toBeVisible();
  await expect(main.getByRole("link", { name: "Reintentar" })).toHaveAttribute("href", "/es/calendar?type=game");
  await expect(main.getByText("Nada a la vista")).toHaveCount(0);
  await expect(main.getByRole("navigation")).toHaveCount(0);
  await expect(main.locator("[role=status]")).toHaveCount(0);
  const box = await main.getByRole("link", { name: "Reintentar" }).boundingBox();
  expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
  await expectNoBlockingViolations(page, "/es/calendar (proveedores caídos)");
});

test("«Reintentar» recarga la página entera (el foco vuelve al principio)", async ({ page }) => {
  await open(page, "/es/calendar");
  await page.getByRole("link", { name: "Reintentar" }).focus();
  await Promise.all([page.waitForEvent("load"), page.keyboard.press("Enter")]);
  await expect(page.locator("main").getByRole("heading", { level: 2, name: "No hemos podido consultar las fechas" })).toBeVisible();
  expect(await page.evaluate(() => document.activeElement === document.body)).toBe(true);
});

test("reflow a 320 px y Tab con foco visible", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await open(page, "/es/calendar");
  await expectNoHorizontalScroll(page, 320);
  const stops = await walkTab(page, 40);
  expect(stops.some((s) => s.name?.includes("Reintentar"))).toBe(true);
  expect(stops.filter((s) => !s.visible || !s.indicator)).toEqual([]);
});
