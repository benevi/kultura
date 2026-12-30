/**
 * Alto contraste de Windows (`forced-colors`): el navegador quita los fondos,
 * así que la página actual y la vista elegida necesitan otra marca visible.
 */
import { expect, test, type Locator } from "@playwright/test";
import { isolateNetwork, open, signIn } from "./helpers";

test.use({ contextOptions: { forcedColors: "active" } });

test.beforeEach(async ({ context, baseURL }) => {
  await isolateNetwork(context);
  await signIn(context, baseURL!);
  await context.addCookies([{ name: "kultura_sala_prueba", value: "1", url: baseURL! }]);
});

/** Color de la barra que dibuja un pseudoelemento, y el del fondo de la página. */
function bar(link: Locator, pseudo: "::before" | "::after") {
  return link.evaluate((el, p) => {
    const probe = document.createElement("i");
    probe.style.backgroundColor = "Canvas";
    document.body.append(probe);
    const canvas = getComputedStyle(probe).backgroundColor;
    probe.remove();
    return { bar: getComputedStyle(el, p).backgroundColor, canvas };
  }, pseudo);
}

test("la página actual del menú y la vista de Biblioteca se distinguen", async ({ page }, testInfo) => {
  await open(page, "/es/library");
  const mobile = testInfo.project.name === "movil-390";
  const current = page.locator(`${mobile ? "[data-bottom-nav]" : "header nav"} a[aria-current="page"]`).first();
  const { bar: color, canvas } = await bar(current, mobile ? "::before" : "::after");
  expect(color).not.toBe(canvas);

  const view = page.locator('main nav a[aria-current="page"]').first();
  await expect(view).toHaveCSS("text-decoration-line", "underline");
});
