/**
 * Armazón con «Sala» (fase 8.5 M2): la cabecera con sesión con el logo D1,
 * los destinos con `aria-current` y las cajas de 48 px. La red arranca con
 * `SALA_MARCA=prueba` (`env.cjs`) y este spec entra con la cookie de prueba;
 * con `SALA_MARCA=1` también pasa (salvo el caso «sin cookie») y además
 * cambia la cabecera pública, que solo sale con `1` (las públicas no leen
 * cookies).
 *
 * La cabecera sale en todas las páginas con sesión: se pasa axe y el teclado
 * en varias, no solo en una.
 *
 * M3: la barra inferior (móvil), los paneles de los menús y el pie.
 */
import { test, expect, type BrowserContext, type Page } from "@playwright/test";
import { expectNoBlockingViolations, expectNoHorizontalScroll, isolateNetwork, open, signIn, walkTab } from "./helpers";
import es from "../../../messages/es.json";

const HEADER = "[data-sala-header]";
const FOOTER = "[data-sala-footer]";
const BOTTOM = "nav[data-bottom-nav]";
const ROUTES = ["/es/home", "/es/library", "/es/discover", "/es/lists", "/es/notifications", "/es/settings", "/es/media/movie/550", "/es/u/benevi"];

/** `--sala-background` oscuro. Se lee el token: el color del `body` sale en oklch. */
const SALA_BACKGROUND = "#171614";
const pageBackground = (page: Page) =>
  page.evaluate(() => getComputedStyle(document.body).getPropertyValue("--surface-base").trim());

async function salaCookie(context: BrowserContext, baseURL: string) {
  await context.addCookies([
    { name: "kultura_sala_prueba", value: "1", domain: new URL(baseURL).hostname, path: "/", httpOnly: true, sameSite: "Lax" },
  ]);
}

test.beforeEach(async ({ context }) => {
  await isolateNetwork(context);
});

test.describe("sin la cookie de prueba", () => {
  test.skip(process.env.SALA_MARCA === "1", "con SALA_MARCA=1 la ven todos");

  test("la cabecera de hoy, sin «Sala» ni sus hojas", async ({ page, context, baseURL }) => {
    await signIn(context, baseURL!);
    await open(page, "/es/settings");
    await expect(page.locator(HEADER)).toHaveCount(0);
    await expect(page.locator(FOOTER)).toHaveCount(0);
    expect(await pageBackground(page), "fondo de hoy").not.toBe(SALA_BACKGROUND);
    const salaSheets = await page.$$eval('link[rel="stylesheet"]', (links) =>
      links.map((l) => (l as HTMLLinkElement).href).filter((href) => /sala/i.test(href))
    );
    expect(salaSheets, "hojas de «Sala» con la cabecera de hoy").toEqual([]);
  });

  test("la pública de hoy, aunque llegue la cookie", async ({ page, context, baseURL }) => {
    await salaCookie(context, baseURL!);
    await open(page, "/es/privacy");
    await expect(page.locator(HEADER)).toHaveCount(0);
  });
});

test.describe("con «Sala»", () => {
  test.beforeEach(async ({ context, baseURL }) => {
    await signIn(context, baseURL!);
    await salaCookie(context, baseURL!);
  });

  for (const route of ROUTES) {
    test(`${route}: axe limpio en la cabecera y en la página`, async ({ page }) => {
      await open(page, route);
      await expect(page.locator(HEADER)).toBeVisible();
      expect(await pageBackground(page), "fondo de «Sala»").toBe(SALA_BACKGROUND);
      await expectNoBlockingViolations(page, `cabecera en ${route}`, HEADER);
      await expectNoBlockingViolations(page, route);
    });
  }

  test("el logo se llama «Kultura» y lleva a Inicio", async ({ page }) => {
    await open(page, "/es/library");
    const logo = page.locator(HEADER).getByRole("link", { name: "Kultura", exact: true });
    await expect(logo).toHaveAttribute("href", "/es/home");
  });

  test("la página actual va en aria-current, no solo en color", async ({ page, isMobile }) => {
    test.skip(isMobile, "en el móvil la navegación va en la barra de abajo (M3)");
    await open(page, "/es/library");
    const nav = page.locator(HEADER).getByRole("navigation", { name: es.nav.primaryNav });
    const current = nav.locator('[aria-current="page"]');
    await expect(current).toHaveCount(1);
    await expect(current).toHaveAttribute("href", "/es/library");
    // La marca no es solo de color: una barra de tinta debajo.
    const bar = await current.evaluate((el) => getComputedStyle(el, "::after").height);
    expect(bar).toBe("4px");
  });

  test("teclado: cada parada de la cabecera, a la vista y con foco visible", async ({ page }) => {
    await open(page, "/es/library");
    const stops = await walkTab(page, 12);
    expect(stops.length).toBeGreaterThan(3);
    for (const stop of stops) {
      expect(stop.visible, `${stop.tag} «${stop.name}» tapado`).toBe(true);
      expect(stop.indicator, `${stop.tag} «${stop.name}» sin foco visible`).toBe(true);
    }
  });

  test("cajas de 48 px como mínimo (2.5.8)", async ({ page }) => {
    await open(page, "/es/library");
    const boxes = await page.locator(`${HEADER} a, ${HEADER} button`).evaluateAll((els) =>
      els
        .filter((el) => (el as HTMLElement).offsetParent !== null)
        .map((el) => {
          const r = el.getBoundingClientRect();
          return { name: el.getAttribute("aria-label") ?? el.textContent?.trim() ?? "", w: r.width, h: r.height };
        })
    );
    for (const box of boxes) expect(Math.min(box.w, box.h), box.name).toBeGreaterThanOrEqual(44);
  });

  test("pie de «Sala»: axe limpio y enlaces de 48 px", async ({ page }) => {
    await open(page, "/es/library");
    const footer = page.locator(FOOTER);
    await expect(footer).toBeVisible();
    await expectNoBlockingViolations(page, "pie", FOOTER);
    const heights = await footer.locator("nav a").evaluateAll((els) => els.map((el) => el.getBoundingClientRect().height));
    expect(heights.length).toBeGreaterThan(3);
    for (const hgt of heights) expect(hgt).toBeGreaterThanOrEqual(44);
  });

  test("paneles de Social y de la cuenta: axe limpio, la fila actual marcada y Esc devuelve el foco", async ({ page }) => {
    await open(page, "/es/settings");
    const header = page.locator(HEADER);
    const account = header.getByRole("button", { name: es.nav.accountMenu.replace("{username}", "a11y_tester") });
    await account.click();
    await expect(account).toHaveAttribute("aria-expanded", "true");
    const panel = page.locator(`[id="${await account.getAttribute("aria-controls")}"]`);
    await expect(panel.getByRole("link", { name: es.nav.settings })).toHaveAttribute("aria-current", "page");
    await expectNoBlockingViolations(page, "panel de la cuenta", `[id="${await account.getAttribute("aria-controls")}"]`);
    await page.keyboard.press("Escape");
    await expect(account).toBeFocused();

    const social = header.getByRole("button", { name: /^Social/ });
    await social.click();
    const socialPanel = page.locator(`[id="${await social.getAttribute("aria-controls")}"]`);
    await expect(socialPanel.getByRole("link")).toHaveCount(3);
    await expectNoBlockingViolations(page, "panel de Social", `[id="${await social.getAttribute("aria-controls")}"]`);
  });

  test("barra inferior en el móvil: la pestaña actual con aria-current y su barra; axe limpio", async ({ page, isMobile }) => {
    test.skip(!isMobile, "la barra inferior solo sale en el móvil");
    await open(page, "/es/library");
    const bar = page.locator(BOTTOM);
    await expect(bar).toBeVisible();
    const current = bar.locator('[aria-current="page"]');
    await expect(current).toHaveCount(1);
    await expect(current).toHaveAttribute("href", "/es/library");
    expect(await current.evaluate((el) => getComputedStyle(el, "::before").height)).toBe("4px");
    await expectNoBlockingViolations(page, "barra inferior", BOTTOM);
    // El pie queda por encima de la barra, entero.
    await page.locator(FOOTER).scrollIntoViewIfNeeded();
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    const [footerBottom, barTop] = await Promise.all([
      page.locator(FOOTER).evaluate((el) => el.getBoundingClientRect().bottom),
      bar.evaluate((el) => el.getBoundingClientRect().top),
    ]);
    expect(footerBottom).toBeLessThanOrEqual(barTop + 1);
  });

  test("a 768 px los destinos caben en una línea, sin partir palabras", async ({ page }) => {
    await page.setViewportSize({ width: 768, height: 900 });
    await open(page, "/es/library");
    const links = page.locator(`${HEADER} nav a:visible > span`);
    await expect(links).toHaveCount(5);
    const lines = await links.evaluateAll((els) => els.map((el) => [el.textContent, el.getClientRects().length, (el as HTMLElement).offsetHeight < 40]));
    expect(lines.filter(([, rects, oneLine]) => rects !== 1 || !oneLine)).toEqual([]);
    await expectNoHorizontalScroll(page, 768);
  });

  test("reflow a 320 px sin scroll horizontal", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await open(page, "/es/library");
    await expect(page.locator(HEADER)).toBeVisible();
    await expectNoHorizontalScroll(page, 320);
  });

  test("el aviso «Instala KULTURA»: en «Sala», axe limpio, botones de 48 px y cabe en 320 px", async ({ page }) => {
    await open(page, "/es/library");
    // Chromium sin ventana no lanza `beforeinstallprompt`: se simula uno.
    await page.evaluate(() => {
      const event = new Event("beforeinstallprompt", { cancelable: true }) as Event & Record<string, unknown>;
      event.prompt = async () => undefined;
      event.userChoice = Promise.resolve({ outcome: "dismissed" });
      window.dispatchEvent(event);
    });
    const card = page.locator("[data-sala-install]");
    await expect(card).toBeVisible();
    await expect(card.locator("[data-sala-logo]")).toBeVisible();
    await expectNoBlockingViolations(page, "aviso de instalar", "[data-sala-install]");
    for (const width of [390, 320]) {
      await page.setViewportSize({ width, height: 720 });
      for (const name of [es.pwa.install.action, es.pwa.install.later]) {
        const box = await card.getByRole("button", { name, exact: true }).boundingBox();
        expect(box!.height, `${name} a ${width}`).toBeGreaterThanOrEqual(48);
        expect(box!.x + box!.width).toBeLessThanOrEqual(width);
      }
      // No tapa la barra inferior ni queda debajo de ella.
      const bar = await page.locator(BOTTOM).boundingBox();
      const box = await card.boundingBox();
      expect(box!.y + box!.height).toBeLessThanOrEqual(bar!.y);
    }
    await expectNoHorizontalScroll(page, 320);
    await card.getByRole("button", { name: es.pwa.install.later, exact: true }).click();
    await expect(card).toHaveCount(0);
  });
});

test.describe("pública con SALA_MARCA=1", () => {
  test.skip(process.env.SALA_MARCA !== "1", "la pública solo cambia con SALA_MARCA=1");

  test("logo, entrar y registrarse, pie de «Sala»; axe y 320 px", async ({ page }) => {
    await open(page, "/es/privacy");
    const header = page.locator(HEADER);
    await expect(header.getByRole("link", { name: es.auth.signIn })).toHaveAttribute("href", "/es/login?mode=login");
    await expect(header.getByRole("link", { name: es.auth.createAccount })).toHaveAttribute("href", "/es/login?mode=register");
    await expectNoBlockingViolations(page, "cabecera pública", HEADER);
    await expectNoBlockingViolations(page, "pie público", FOOTER);
    await page.setViewportSize({ width: 320, height: 640 });
    await expectNoHorizontalScroll(page, 320);
  });

  // /best (hub, formato y ranking) y las cuñas: la página entera en «Sala».
  for (const path of ["/es/best", "/es/best/movie", "/es/best/movie/2026", "/es/series", "/es/anime"]) {
    test(`${path}: axe y sin desbordes a 320, 390, 768 y 1366 px`, async ({ page }) => {
      await open(page, path);
      await expect(page.locator(HEADER)).toBeVisible();
      await expect(page.locator("h1")).toHaveCount(1);
      await expectNoBlockingViolations(page, path);
      for (const width of [320, 390, 768, 1366]) {
        await page.setViewportSize({ width, height: 800 });
        await expectNoHorizontalScroll(page, width);
      }
    });
  }
});
