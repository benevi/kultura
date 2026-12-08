/**
 * Fase 8.5 En1: la entrada en «Sala» (bandera SALA_ENTRADA, «prueba» en el CI:
 * se ve con la cookie de prueba). Entrar, crear cuenta y recuperar: axe sobre
 * la página entera (también con los errores a la vista), el recorrido con Tab
 * con el foco siempre a la vista, zonas de 24 px o más, 320 px sin
 * desplazamiento lateral y el equivalente a un 200 % de zoom.
 */
import { test, expect, type Page } from "@playwright/test";
import { expectNoBlockingViolations, expectNoHorizontalScroll, isolateNetwork, open, walkTab } from "./helpers";
import es from "../../../messages/es.json";
import en from "../../../messages/en.json";

const MODES = [
  { mode: "login", path: "/es/login", h1: es.auth.loginTitle, submit: es.auth.signIn },
  { mode: "register", path: "/es/login?mode=register", h1: es.auth.registerTitle, submit: es.auth.createAccount },
  { mode: "reset", path: "/es/login?mode=reset", h1: es.auth.resetTitle, submit: es.auth.sendResetLink },
  { mode: "login", path: "/en/login", h1: en.auth.loginTitle, submit: en.auth.signIn },
] as const;

async function salaCookie(page: Page, baseURL: string) {
  await page.context().addCookies([
    { name: "kultura_sala_prueba", value: "1", domain: new URL(baseURL).hostname, path: "/", httpOnly: true, sameSite: "Lax" },
  ]);
}

/** Abre la entrada en «Sala» y espera a que se hidrate (el envío se activa). */
async function openSala(page: Page, path: string, submit: string) {
  await open(page, path);
  await expect(page.locator("[data-sala-entrada]")).toHaveCount(1);
  await expect(page.getByRole("button", { name: submit, exact: true })).toBeEnabled();
}

test.beforeEach(async ({ context, page, baseURL }) => {
  await isolateNetwork(context);
  await salaCookie(page, baseURL!);
});

for (const m of MODES) {
  test(`${m.path}: h1 visible, un solo main y pie, y axe sobre la página entera`, async ({ page }) => {
    await openSala(page, m.path, m.submit);
    await expect(page.locator(`[data-sala-login="${m.mode}"]`)).toHaveCount(1);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(m.h1);
    await expect(page.getByRole("main")).toHaveCount(1);
    await expect(page.getByRole("contentinfo")).toHaveCount(1);
    await expect(page.locator("[data-sala-entrada]")).toHaveAttribute("data-theme", "dark");
    await expectNoBlockingViolations(page, `entrada sala ${m.path}`);
  });

  test(`${m.path}: a 320 px sin desplazamiento lateral`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 720 });
    await openSala(page, m.path, m.submit);
    await expectNoHorizontalScroll(page, 320);
  });
}

test("crear cuenta con los errores a la vista: el foco va al primero y axe no se queja", async ({ page }) => {
  await openSala(page, "/es/login?mode=register", es.auth.createAccount);
  await page.getByRole("button", { name: es.auth.createAccount, exact: true }).click();
  const email = page.getByRole("textbox", { name: es.auth.email });
  await expect(email).toHaveAttribute("aria-invalid", "true");
  await expect(email).toBeFocused();
  await page.getByRole("textbox", { name: es.auth.email }).fill("nueva@ejemplo.com");
  await page.getByLabel(es.auth.password, { exact: true }).fill("contrasena-larga");
  await page.getByRole("button", { name: es.auth.createAccount, exact: true }).click();
  const terms = page.getByRole("checkbox");
  await expect(terms).toBeFocused();
  await expect(terms).toHaveAttribute("aria-invalid", "true");
  await expect(page.getByText(es.auth.termsRequired)).toBeVisible();
  await expectNoBlockingViolations(page, "crear cuenta con errores");
});

test("teclado: se recorre entero y cada parada se ve", async ({ page }) => {
  await openSala(page, "/es/login?mode=register", es.auth.createAccount);
  const stops = await walkTab(page, 40);
  expect(stops.some((s) => s.name.includes(es.auth.continueWithGoogle)), "parada en Google").toBe(true);
  expect(stops.filter((s) => s.tag === "input").length, "correo, contraseña y casilla").toBeGreaterThanOrEqual(3);
  expect(stops.some((s) => s.name.includes(es.auth.createAccount)), "parada en «Crear cuenta»").toBe(true);
  const hidden = stops.filter((s) => !s.visible || !s.indicator);
  expect(hidden, "paradas sin foco visible").toEqual([]);
});

test("botones, campos y enlaces sueltos miden 24 px o más (2.5.8)", async ({ page }) => {
  await openSala(page, "/es/login?mode=register", es.auth.createAccount);
  // Los enlaces dentro de una frase (casilla, primera capa, atribución) están exentos.
  const small = await page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>("main button, main input, main a, header a, footer nav a")]
      .filter((el) => !el.closest("p, label") || el.tagName === "INPUT" || el.tagName === "BUTTON")
      .filter((el) => el.offsetParent !== null || el.tagName === "INPUT")
      .map((el) => {
        const target = el.tagName === "INPUT" && (el as HTMLInputElement).type === "checkbox" ? el.closest("label")! : el;
        const r = target.getBoundingClientRect();
        return { el: `${el.tagName} ${el.textContent?.trim() || el.getAttribute("aria-label") || el.id}`, w: r.width, h: r.height };
      })
      .filter((x) => x.w < 24 || x.h < 24)
  );
  expect(small).toEqual([]);
});

test("al equivalente de un 200 % (640 px de ancho) todo cabe y la imagen no se carga", async ({ page }) => {
  await page.setViewportSize({ width: 640, height: 400 });
  const images: string[] = [];
  page.on("request", (r) => {
    if (r.resourceType() === "image" && r.url().includes("/landing/")) images.push(r.url());
  });
  await openSala(page, "/es/login", es.auth.signIn);
  await expectNoHorizontalScroll(page, 640);
  await expect(page.locator("[data-sala-entrada] aside")).toBeHidden();
  expect(images, "la imagen de escritorio no se pide en pantallas estrechas").toEqual([]);
});

test("en escritorio, la imagen de la semana con su pie, y se pide", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const image = page.waitForRequest((r) => r.resourceType() === "image" && r.url().includes("/landing/"));
  await openSala(page, "/es/login", es.auth.signIn);
  await image;
  const aside = page.locator("[data-sala-entrada] aside");
  await expect(aside).toBeVisible();
  await expect(aside.locator("figcaption")).not.toBeEmpty();
  await expect(aside.locator("img")).toHaveAttribute("alt", "");
});

test("«¿Olvidaste tu contraseña?»: el foco va al título y el correo se queda", async ({ page }) => {
  await openSala(page, "/es/login", es.auth.signIn);
  await page.getByRole("textbox", { name: es.auth.email }).fill("yo@ejemplo.com");
  await page.getByRole("link", { name: es.auth.forgotPassword }).click();
  const heading = page.getByRole("heading", { level: 1 });
  await expect(heading).toHaveText(es.auth.resetTitle);
  await expect(heading).toBeFocused();
  await expect(page.getByRole("textbox", { name: es.auth.email })).toHaveValue("yo@ejemplo.com");
});

test("sin la cookie de prueba, la página de hoy", async ({ page }) => {
  await page.context().clearCookies();
  await open(page, "/es/login");
  await expect(page.locator("[data-sala-entrada]")).toHaveCount(0);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(es.auth.loginTitle);
});
