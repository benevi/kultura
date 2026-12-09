/**
 * Fase 8.5 En5a y En5b: la portada en «Sala» (`SALA_ENTRADA=1`). La portada es
 * estática y no lee la cookie de prueba ([Q3]): con `prueba` (`env.cjs`, el
 * CI) sale la de hoy y este spec solo comprueba eso; con la red arrancada con
 * `SALA_ENTRADA=1` comprueba la de «Sala» (axe en es y en, cabecera encima de
 * la imagen, foco de 3 px sin recortes, contraste del botón de la escena,
 * objetivos de 24 px o más, 320 px y teclado; En5b: la palabra es el trazado
 * del logo, texto en Instrument Sans, `h2` en Anybody y nada por debajo de
 * 14 px). `pages.spec.ts` pasa axe,
 * reflow y Tab en la portada con cualquiera de las dos.
 */
import { test, expect } from "@playwright/test";
import { expectNoBlockingViolations, expectNoHorizontalScroll, isolateNetwork, open, walkTab } from "./helpers";
import es from "../../../messages/es.json";
import en from "../../../messages/en.json";

const ON = process.env.SALA_ENTRADA === "1";
const HEADER = "[data-sala-header]";

test.beforeEach(async ({ context }) => {
  await isolateNetwork(context);
});

test("sin SALA_ENTRADA=1, la portada de hoy aunque haya cookie de prueba", async ({ page, baseURL }) => {
  test.skip(ON, "con SALA_ENTRADA=1 la ven todos");
  await page.context().addCookies([
    { name: "kultura_sala_prueba", value: "1", domain: new URL(baseURL!).hostname, path: "/", httpOnly: true, sameSite: "Lax" },
  ]);
  await open(page, "/es");
  await expect(page.locator(".kl")).toHaveCount(1);
  await expect(page.locator(".kl.is-sala")).toHaveCount(0);
  await expect(page.locator(HEADER)).toHaveCount(0);
});

test.describe("con SALA_ENTRADA=1", () => {
  test.skip(!ON, "la portada solo cambia con SALA_ENTRADA=1");

  test("cabecera de «Sala» encima de la imagen, pie de «Sala» y axe (es)", async ({ page }) => {
    await open(page, "/es");
    await expect(page.locator(".kl.is-sala")).toHaveCount(1);
    const header = page.locator(HEADER);
    await expect(header.getByRole("link", { name: es.landing.nav.login })).toBeVisible();
    await expect(header.getByRole("link", { name: es.landing.hero.cta })).toBeVisible();
    // Las ventanas que pinta WebGL, también rectas.
    expect(await page.locator(".kl").evaluate((el) => getComputedStyle(el).getPropertyValue("--kl-cut").trim())).toBe("0");
    // Encima de la imagen: la cabecera no empuja la portada.
    const top = await page.locator(".kl-stage").evaluate((el) => el.getBoundingClientRect().top);
    expect(top).toBe(0);
    await expect(page.locator("[data-sala-footer]")).toHaveCount(1);
    await expectNoBlockingViolations(page, "portada sala es");
  });

  test("en inglés, con sus textos, y axe", async ({ page }) => {
    await open(page, "/en");
    await expect(page.locator(HEADER).getByRole("link", { name: en.landing.nav.login })).toBeVisible();
    await expectNoBlockingViolations(page, "portada sala en");
  });

  test("«Crear cuenta» de la portada: color de cada escena con contraste ≥ 4,5:1, foco de 3 px sin `clip-path` encima", async ({ page }) => {
    await open(page, "/es");
    const cta = page.locator(".kl-stage .kl-scene-btn");
    const segs = page.locator(".kl-segs button[data-i]");
    const n = Math.max(1, await segs.count());
    for (let i = 0; i < n; i++) {
    if (i > 0) await segs.nth(i).click();
    await cta.focus();
    const info = await cta.evaluate((el) => {
      const lum = (c: string) => {
        const [r, g, b] = (c.match(/[\d.]+/g) ?? []).slice(0, 3).map((v) => Number(v) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
        return 0.2126 * r + 0.7152 * g + 0.0722 * b;
      };
      const s = getComputedStyle(el);
      const a = lum(s.backgroundColor);
      const b = lum(s.color);
      let clipped = false;
      for (let n: Element | null = el; n; n = n.parentElement) if (getComputedStyle(n).clipPath !== "none") clipped = true;
      return { ratio: (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05), outline: s.outlineWidth, style: s.outlineStyle, clipped };
    });
    expect(info.ratio, `escena ${i}`).toBeGreaterThanOrEqual(4.5);
    expect(info.clipped).toBe(false);
    // El anillo, con el foco del teclado (tras un clic, `focus()` no da `:focus-visible`).
    if (i === 0) {
      expect(info.style).not.toBe("none");
      expect(parseFloat(info.outline)).toBeGreaterThanOrEqual(3);
    }
    }
  });

  test("esquinas rectas: ninguna ventana ni marca con `clip-path`", async ({ page }) => {
    await open(page, "/es");
    const clipped = await page.evaluate(
      () => [...document.querySelectorAll(".kl-win, .kl-dot, .kl-scene-btn, [data-sala-header] a, .kl-closing a")].filter((el) => getComputedStyle(el).clipPath !== "none").length
    );
    expect(clipped).toBe(0);
  });

  test("botones y enlaces de la cabecera, la portada y el pie miden 24 px o más (2.5.8)", async ({ page }) => {
    await open(page, "/es");
    const small = await page.evaluate(() =>
      [...document.querySelectorAll<HTMLElement>("[data-sala-header] a, .kl-hero-foot a, .kl-hero-foot button, [data-sala-footer] nav a")]
        .filter((el) => el.offsetParent !== null)
        .map((el) => {
          const r = el.getBoundingClientRect();
          return { el: el.textContent?.trim() || el.getAttribute("aria-label"), w: r.width, h: r.height };
        })
        .filter((x) => x.w < 24 || x.h < 24)
    );
    expect(small).toEqual([]);
  });

  test("tipografía (En5b): la palabra es el logo a lo ancho, texto en Instrument Sans, `h2` en Anybody, nada por debajo de 14 px", async ({ page }) => {
    await open(page, "/es");
    await page.evaluate(() => document.fonts.ready);
    const info = await page.evaluate(() => {
      const kl = document.querySelector(".kl.is-sala")!;
      const word = document.querySelector(".kl-word svg")!.getBoundingClientRect();
      const box = document.querySelector(".kl-word")!.getBoundingClientRect();
      const fam = (sel: string) => getComputedStyle(document.querySelector(sel)!).fontFamily;
      // Texto visible (hojas con texto propio) por debajo de 14 px. Fuera la
      // atribución de datos: es el componente común de los pies de «Sala»
      // (12 px en todas partes), no de la portada.
      const small = [...kl.querySelectorAll<HTMLElement>("*")]
        .filter((el) => [...el.childNodes].some((n) => n.nodeType === Node.TEXT_NODE && n.textContent!.trim()))
        .filter((el) => el.getClientRects().length > 0 && !el.closest(".kl-sr, [aria-hidden=true], .kl-legal > :not(p:first-child)"))
        .filter((el) => parseFloat(getComputedStyle(el).fontSize) < 14)
        .map((el) => `${el.tagName}.${el.className}: ${getComputedStyle(el).fontSize}`);
      return {
        word: word.width / window.innerWidth,
        // Centrada: el mismo hueco a cada lado (±1 px).
        gaps: Math.abs((word.left - box.left) - (box.right - word.right)),
        // Las fuentes, cargadas de verdad (no solo declaradas).
        loaded: [document.fonts.check('600 17px "Instrument Sans"'), document.fonts.check('800 48px "Anybody"')],
        body: fam(".kl-lead"),
        h2: [...document.querySelectorAll(".kl h2")].map((h) => getComputedStyle(h).fontFamily),
        h3: fam(".kl-card h3"),
        small,
      };
    });
    expect(info.word).toBeGreaterThan(0.9);
    expect(info.gaps).toBeLessThanOrEqual(1);
    expect(info.loaded).toEqual([true, true]);
    expect(info.body).toMatch(/^"?Instrument Sans/);
    expect(info.h3).toMatch(/^"?Instrument Sans/);
    expect(info.h2.length).toBeGreaterThan(0);
    for (const f of info.h2) expect(f).toMatch(/^"?Anybody/);
    expect(info.small).toEqual([]);
  });

  test("teclado: cada parada se ve y tiene foco", async ({ page }) => {
    await open(page, "/es");
    const stops = await walkTab(page, 14);
    expect(stops.some((s) => s.name.includes(es.landing.hero.cta))).toBe(true);
    expect(stops.filter((s) => !s.visible || !s.indicator)).toEqual([]);
  });
});

test.describe("con SALA_ENTRADA=1, a 320 px", () => {
  test.skip(!ON, "la portada solo cambia con SALA_ENTRADA=1");
  test.use({ viewport: { width: 320, height: 720 } });

  test("cabecera con el símbolo, «Entrar» y «Crear cuenta» en una línea, la palabra debajo, sin desplazamiento lateral", async ({ page }) => {
    await open(page, "/es");
    const header = page.locator(HEADER);
    // Una línea por botón: 48 px de caja (52 con margen de redondeo).
    for (const a of await header.locator("a:visible").all()) {
      expect((await a.boundingBox())!.height).toBeLessThanOrEqual(52);
    }
    const bottom = await header.evaluate((el) => el.getBoundingClientRect().bottom - 36);
    const word = await page.locator(".kl-word svg").evaluate((el) => el.getBoundingClientRect().top);
    expect(word, "la palabra empieza bajo la parte opaca del velo").toBeGreaterThanOrEqual(bottom);
    await expect(header.getByRole("link", { name: es.landing.hero.cta })).toBeVisible();
    await expectNoHorizontalScroll(page, 320);
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await expectNoHorizontalScroll(page, 320);
  });

  test("comparativa (En6e): la tabla no se corta; si no cabe, se desplaza en una región con nombre y foco", async ({ page }) => {
    await open(page, "/es");
    const wrap = page.locator("#comparativa .kl-matrix-wrap");
    await expect(wrap).toHaveAttribute("role", "region");
    await expect(wrap).toHaveAttribute("tabindex", "0");
    const box = (await wrap.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width, "la región cabe en la ventana").toBeLessThanOrEqual(320);
    // Lo que no cabe se alcanza desplazando la región, no queda recortado por `.kl`.
    const { scroll, client } = await wrap.evaluate((el) => ({ scroll: el.scrollWidth, client: el.clientWidth }));
    await wrap.evaluate((el) => { el.scrollLeft = el.scrollWidth; });
    const last = await page.locator("#comparativa thead th").last().boundingBox();
    expect(last!.x + last!.width, `última columna visible (scroll ${scroll}, caja ${client})`).toBeLessThanOrEqual(320 + 1);
  });
});

