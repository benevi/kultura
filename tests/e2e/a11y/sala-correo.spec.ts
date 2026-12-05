/**
 * Páginas del correo en «Sala» (fase 8.5 Av3, bandera SALA_AVISOS en «prueba»).
 *
 * `/email/confirm` y `/email/unsubscribe` sin sesión, con la cookie de
 * prueba. En cada estado: un `h1` que lo dice, axe sin fallos, sin
 * desplazamiento lateral a 320 (la página se abre ya a 320) y, si hay que
 * pulsar, un botón con nombre dentro del formulario y de 24 px o más; con
 * Tab, el botón y después las salidas, con el foco a la vista. Las fichas se
 * firman con el secreto de prueba de `env.cjs`: el spec importa
 * `unsubscribe-token` y `consent` de `src/` por ruta relativa, que solo usan
 * `node:crypto` (si un día importan con `@/` o `server-only`, pasar la firma
 * a un ayudante .cjs).
 */
import { test, expect, type Page } from "@playwright/test";
import { expectNoBlockingViolations, expectNoHorizontalScroll, isolateNetwork, open } from "./helpers";
import { createOptinToken, createUnsubscribeToken } from "../../../src/lib/email/unsubscribe-token";
import { WEEKLY_EMAIL_CONSENT_VERSION } from "../../../src/lib/email/consent";
import es from "../../../messages/es.json";
import en from "../../../messages/en.json";
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { A11Y_ENV } = require("./env.cjs");

const SECRET: string = A11Y_ENV.EMAIL_TOKEN_SECRET;
const U = "11111111-1111-4111-8111-111111111111";
const c = es.email.confirm;
const u = es.email.unsubscribe;
const ce = en.email.confirm;
const ue = en.email.unsubscribe;

interface Case {
  name: string;
  path: () => string;
  view: string;
  tone: "neutral" | "error";
  h1: string;
  button?: string;
  links: string[];
}

const CASES: Case[] = [
  { name: "alta: confirmar", path: () => `/es/email/confirm?t=${createOptinToken(U, "a@x.es", WEEKLY_EMAIL_CONSENT_VERSION, SECRET)}`, view: "confirm", tone: "neutral", h1: c.title, button: c.confirm, links: [c.settings] },
  { name: "alta: hecho", path: () => "/es/email/confirm?status=done", view: "done", tone: "neutral", h1: c.doneTitle, links: [c.calendar, c.settings] },
  { name: "alta: enlace no válido", path: () => "/es/email/confirm?status=invalid", view: "invalid", tone: "error", h1: c.invalidTitle, links: [c.settings] },
  { name: "alta: texto cambiado", path: () => `/es/email/confirm?t=${createOptinToken(U, "a@x.es", "2020-01-v0", SECRET)}`, view: "stale", tone: "error", h1: c.staleTitle, links: [c.settings] },
  { name: "alta: error", path: () => "/es/email/confirm?status=error&t=v1.a.b", view: "error", tone: "error", h1: c.errorTitle, button: c.retry, links: [c.settings] },
  { name: "baja: confirmar", path: () => `/es/email/unsubscribe?t=${createUnsubscribeToken(U, SECRET)}`, view: "confirm", tone: "neutral", h1: u.title, button: u.confirm, links: [u.settings] },
  { name: "baja: hecho", path: () => "/es/email/unsubscribe?status=done", view: "done", tone: "neutral", h1: u.doneTitle, links: [u.settings, u.home] },
  { name: "baja: enlace no válido", path: () => "/es/email/unsubscribe?status=invalid", view: "invalid", tone: "error", h1: u.invalidTitle, links: [u.settings, u.home] },
  { name: "baja: error", path: () => "/es/email/unsubscribe?status=error&t=v1.a.b", view: "error", tone: "error", h1: u.errorTitle, button: u.retry, links: [u.settings] },
  // En inglés: otros textos (más largos) y otro `lang`.
  { name: "en, alta: confirmar", path: () => `/en/email/confirm?t=${createOptinToken(U, "a@x.es", WEEKLY_EMAIL_CONSENT_VERSION, SECRET)}`, view: "confirm", tone: "neutral", h1: ce.title, button: ce.confirm, links: [ce.settings] },
  { name: "en, baja: enlace no válido", path: () => "/en/email/unsubscribe?status=invalid", view: "invalid", tone: "error", h1: ue.invalidTitle, links: [ue.settings, ue.home] },
];

async function salaCookie(page: Page, baseURL: string) {
  await page.context().addCookies([
    { name: "kultura_sala_prueba", value: "1", domain: new URL(baseURL).hostname, path: "/", httpOnly: true, sameSite: "Lax" },
  ]);
}

test.beforeEach(async ({ context }) => {
  await isolateNetwork(context);
});

for (const k of CASES) {
  test(`${k.name}: h1, salidas, botón y axe`, async ({ page, baseURL }) => {
    await salaCookie(page, baseURL!);
    await open(page, k.path());
    const main = page.locator(`main[data-sala-email="${k.view}"]`);
    await expect(main).toHaveCount(1);
    await expect(main.locator(`[data-sala-block-state="${k.tone}"]`)).toHaveCount(1);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(k.h1);
    // Sin sesión: no hace falta entrar.
    expect(new URL(page.url()).pathname).toMatch(/^\/(es|en)\/email\//);

    // Las salidas, en orden y sin más (el correo de contacto va dentro de la frase).
    const names = await main.locator('a:not([href^="mailto:"])').evaluateAll((as) => as.map((a) => a.textContent?.trim()));
    expect(names).toEqual(k.links);
    if (k.button) {
      const button = main.getByRole("button", { name: k.button });
      await expect(button).toHaveAttribute("type", "submit");
      await expect(main.locator("form").getByRole("button")).toHaveCount(1);
      const box = (await button.boundingBox())!;
      expect(box.height).toBeGreaterThanOrEqual(24);
      expect(box.width).toBeGreaterThanOrEqual(24);
    } else {
      await expect(main.getByRole("button")).toHaveCount(0);
    }
    await expectNoBlockingViolations(page, `correo sala ${k.name}`, "main");
  });
}

for (const k of CASES) {
  test(`${k.name}: a 320 px sin desplazamiento lateral`, async ({ page, baseURL }) => {
    await salaCookie(page, baseURL!);
    await page.setViewportSize({ width: 320, height: 640 });
    await open(page, k.path());
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(k.h1);
    await expectNoHorizontalScroll(page, 320);
  });
}

for (const k of CASES.filter((x) => x.button)) {
  test(`${k.name}: con Tab, el botón y después las salidas, con el foco a la vista`, async ({ page, baseURL }) => {
    await salaCookie(page, baseURL!);
    await open(page, k.path());
    const main = page.locator("main");
    // Desde el principio de `main` (la cabecera es de otra pantalla).
    await main.evaluate((m) => {
      m.setAttribute("tabindex", "-1");
      m.focus();
    });
    const order = [main.getByRole("button", { name: k.button }), ...k.links.map((name) => main.getByRole("link", { name }))];
    for (const target of order) {
      await page.keyboard.press("Tab");
      await expect(target).toBeFocused();
      const box = (await target.boundingBox())!;
      const vp = page.viewportSize()!;
      expect(box.y).toBeGreaterThanOrEqual(0);
      expect(box.y + box.height).toBeLessThanOrEqual(vp.height);
      const outline = await target.evaluate((el) => getComputedStyle(el).outlineStyle);
      expect(outline, "anillo de foco").not.toBe("none");
    }
  });
}

test("toda la página (cabecera y pie incluidos) sin fallos de axe", async ({ page, baseURL }) => {
  await salaCookie(page, baseURL!);
  await open(page, CASES[0].path());
  await expectNoBlockingViolations(page, "correo sala página entera");
});

test("sin la cookie de prueba, la página de hoy", async ({ page }) => {
  await open(page, "/es/email/unsubscribe?status=done");
  await expect(page.locator("main[data-sala-email]")).toHaveCount(0);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(u.doneTitle);
});
