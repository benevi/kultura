/**
 * Calendario con «Sala» (fase 8.5 Cal1): orden de las secciones («Últimos 7
 * días» arriba y plegado), encabezados, «Hoy» destacado, estados (parcial,
 * error total, ningún título consultado, biblioteca vacía), fuentes
 * enlazadas y el filtro (Cal3; el vacío con filtro, en el unitario: todas las
 * personas tienen de todo). La red arranca con `SALA_CALENDARIO=prueba`
 * (`env.cjs`) y este spec entra con la cookie de prueba; con
 * `SALA_CALENDARIO=1` también pasa (salvo el caso «sin cookie»).
 *
 * Cada estado es una persona con su sesión (`calendar-fixtures.cjs`):
 * `cal_eventos`, `cal_parcial`, `cal_fallo` y `cal_vacio`; `a11y_tester` es
 * «ningún título consultado». Las fechas de AniList y RAWG pueden no llegar
 * si su disyuntor ya se ha abierto en esta ejecución (el simulado les da 503
 * en otras pantallas): las comprobaciones de `cal_eventos` se apoyan en las
 * de TMDB (hoy, mañana, la semana pasada), que no fallan nunca.
 */
import { test, expect, type BrowserContext, type Page } from "@playwright/test";
import { expectNoBlockingViolations, expectNoHorizontalScroll, isolateNetwork, open, walkTab } from "./helpers";
import es from "../../../messages/es.json";
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { sessionCookie } = require("./session.cjs");
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { SUPABASE_URL } = require("./env.cjs");
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { USER_ID } = require("./fixtures.cjs");
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { CAL_USERS } = require("./calendar-fixtures.cjs");

const t = es.calendar;
const MAIN = "main[data-sala-calendar]";

async function signInAs(context: BrowserContext, baseURL: string, id: string) {
  await context.addCookies([sessionCookie(SUPABASE_URL, new URL(baseURL).hostname, id)]);
}

async function salaCookie(context: BrowserContext, baseURL: string) {
  await context.addCookies([
    { name: "kultura_sala_prueba", value: "1", domain: new URL(baseURL).hostname, path: "/", httpOnly: true, sameSite: "Lax" },
  ]);
}

async function openCalendar(page: Page, path = "/es/calendar") {
  await open(page, path);
  await expect(page.locator(MAIN)).toBeVisible();
}

/** Ningún texto del espacio `calendar` sin traducir («calendar.recentTitle»). */
async function expectNoRawKeys(page: Page) {
  await expect(page.locator("main")).not.toContainText(/\bcalendar\.[a-zA-Z]+/);
}

/** Un solo `h1` y ningún salto de nivel en el `main`. */
async function expectHeadingOutline(page: Page) {
  const levels = await page.locator("main").evaluate((main) =>
    [...main.querySelectorAll("h1,h2,h3,h4,h5,h6")].map((h) => Number(h.tagName.slice(1)))
  );
  expect(levels.filter((l) => l === 1)).toHaveLength(1);
  expect(levels[0]).toBe(1);
  for (let i = 1; i < levels.length; i++) expect(levels[i] - levels[i - 1], `encabezados ${levels.join(",")}`).toBeLessThanOrEqual(1);
}

test.beforeEach(async ({ context }) => {
  await isolateNetwork(context);
});

test.describe("sin la cookie de prueba", () => {
  test.skip(process.env.SALA_CALENDARIO === "1", "con SALA_CALENDARIO=1 lo ven todos");

  test("el calendario de hoy, sin «Sala» ni sus hojas", async ({ context, baseURL, page }) => {
    await signInAs(context, baseURL!, CAL_USERS.eventos.id);
    await open(page, "/es/calendar");
    await expect(page.locator(MAIN)).toHaveCount(0);
    await expect(page.getByRole("heading", { level: 1 })).toContainText(t.title);
    // El orden de hoy: «Próximos días» antes que lo que ya ha salido.
    await expect(page.getByRole("heading", { level: 2 }).first()).toHaveText(t.upcoming);
    // Las hojas de «Sala» no se cargan: sus variables no existen (el nombre de
    // los ficheros CSS de `next build` no dice de quién son).
    const salaToken = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--sala-background").trim());
    expect(salaToken, "variables de «Sala» en el calendario de hoy").toBe("");
  });
});

test.describe("con la cookie de prueba", () => {
  test.beforeEach(async ({ context, baseURL }) => {
    await salaCookie(context, baseURL!);
  });

  test.describe("con fechas", () => {
    test.beforeEach(async ({ context, baseURL }) => {
      await signInAs(context, baseURL!, CAL_USERS.eventos.id);
    });

    test("«Últimos 7 días» arriba y plegado, después «Próximos días»; «Hoy» y «Mañana» destacados", async ({ page }) => {
      await openCalendar(page);
      const main = page.locator(MAIN);
      await expect(main.getByRole("heading", { level: 1, name: t.title })).toBeVisible();
      const order = await main.locator("[data-sala-calendar-section]").evaluateAll((els) =>
        els.map((e) => e.getAttribute("data-sala-calendar-section"))
      );
      expect(order.slice(0, 2)).toEqual(["recent", "upcoming"]);
      if (order.length > 2) expect(order.slice(2)).toEqual(["later"]);

      // Plegado: el resumen dice cuántas fechas hay y lo de dentro no se ve.
      const recent = main.getByRole("region", { name: t.recentTitle });
      const summary = recent.locator("summary");
      await expect(summary).toHaveText(/^Ver (la novedad|las \d+ novedades)$/, { useInnerText: true });
      await expect(recent.getByText("Sangre y fuego", { exact: false })).toBeHidden();

      const upcoming = main.getByRole("region", { name: t.upcoming });
      const days = upcoming.getByRole("heading", { level: 3 });
      await expect(days.nth(0)).toContainText(t.today);
      await expect(days.nth(1)).toContainText(t.tomorrow);
      await expect(days.nth(0).locator("time")).toHaveAttribute("datetime", /^\d{4}-\d{2}-\d{2}$/);
      await expect(upcoming.locator('[data-sala-calendar-day="soon"]')).toHaveCount(2);
      await expect(upcoming.getByRole("link", { name: "La casa del dragón" })).toBeVisible();

      await expectHeadingOutline(page);
      await expectNoRawKeys(page);
      await expect(main.locator("[role=status], [role=alert]")).toHaveCount(0);
      await expectNoBlockingViolations(page, "Calendario con «Sala»");
    });

    test("el plegable se abre con el teclado y enseña lo de la última semana", async ({ page }) => {
      await openCalendar(page);
      const recent = page.locator(MAIN).getByRole("region", { name: t.recentTitle });
      const summary = recent.locator("summary");
      await summary.focus();
      await page.keyboard.press("Enter");
      await expect(recent.locator("details")).toHaveAttribute("open", "");
      await expect(summary).toHaveText(t.recentHide, { useInnerText: true });
      // El foco sigue en el resumen y lo reciente no se destaca como «Hoy».
      await expect(summary).toBeFocused();
      await expect(recent.locator('[data-sala-calendar-day="soon"]')).toHaveCount(0);
      await expect(recent.getByRole("link", { name: "La casa del dragón" })).toBeVisible();
      await expect(recent.getByRole("heading", { level: 3 }).first().locator("time")).toHaveAttribute("datetime", /^\d{4}-\d{2}-\d{2}$/);
      await expectNoBlockingViolations(page, "Calendario con «Sala», últimos 7 días abiertos");
    });

    test("fuentes con TMDB y RAWG enlazados, en 14 px", async ({ page }) => {
      await openCalendar(page);
      const sources = page.locator("[data-sala-calendar-sources]");
      await expect(sources.getByRole("link", { name: /^TMDB/ })).toHaveAttribute("href", "https://www.themoviedb.org/");
      await expect(sources.getByRole("link", { name: /^RAWG/ })).toHaveAttribute("href", "https://rawg.io/");
      const size = await sources.evaluate((p) => parseFloat(getComputedStyle(p).fontSize));
      expect(size).toBeGreaterThanOrEqual(14);
    });

    test("reflow a 320 px y Tab con foco visible", async ({ page }) => {
      await page.setViewportSize({ width: 320, height: 640 });
      await openCalendar(page);
      await expectNoHorizontalScroll(page, 320);
      const stops = await walkTab(page, 60);
      expect(stops.some((s) => s.tag === "summary")).toBe(true);
      // El anillo de las tarjetas (Cal2) va en el `::after` del enlace, que cubre la tarjeta entera: se mide aparte.
      const cards = await page.locator(`${MAIN} [data-sala-card] a`).allTextContents();
      const bad = stops.filter((s) => !s.visible || (!s.indicator && !(s.tag === "a" && cards.includes(s.name))));
      expect(bad, "paradas tapadas o sin foco visible").toEqual([]);
      // Una de «Próximos días»: las de «Últimos 7 días» están plegadas.
      const card = page.locator(`${MAIN} [data-sala-calendar-section=upcoming] [data-sala-card] a`).first();
      await card.focus();
      await expect(card).toBeFocused();
      const ring = await card.evaluate((el) => {
        const after = getComputedStyle(el, "::after");
        return (after.outlineStyle !== "none" && parseFloat(after.outlineWidth) > 0) || (after.boxShadow !== "none" && after.boxShadow !== "");
      });
      expect(ring, "la tarjeta enfocada lleva su anillo").toBe(true);
    });

    test("filtro: «Todo» y los formatos en plural, en líneas a 320 px y con el anillo entero (Cal3)", async ({ page }) => {
      await page.setViewportSize({ width: 320, height: 640 });
      await openCalendar(page);
      const nav = page.locator(MAIN).getByRole("navigation", { name: t.filterLabel });
      const links = nav.getByRole("link");
      await expect(links.first()).toHaveText(t.filterAll);
      await expect(links.first()).toHaveAttribute("aria-current", "page");
      // TMDB no falla nunca: «Series» está; los nombres van en plural, como en «Descubrir».
      await expect(nav.getByRole("link", { name: es.filters.tv, exact: true })).toBeVisible();
      for (const name of await links.allTextContents()) {
        expect([t.filterAll, ...["tv", "anime", "movie", "game", "manga"].map((k) => es.filters[k as keyof typeof es.filters])]).toContain(name);
      }
      await expectNoHorizontalScroll(page, 320);
      // Nada entre el filtro y la página recorta (K5): ni la lista ni sus padres desplazan ni ocultan.
      const clipped = await nav.evaluate((el) => {
        const out: string[] = [];
        for (let n: HTMLElement | null = el.querySelector("ul"); n && n.tagName !== "MAIN"; n = n.parentElement) {
          const st = getComputedStyle(n);
          if (st.overflowX !== "visible" || st.overflowY !== "visible") out.push(`${n.tagName}: ${st.overflowX}/${st.overflowY}`);
        }
        return out;
      });
      expect(clipped).toEqual([]);
      // Cada enlace, con el teclado (Tab: `:focus-visible`): anillo visible y dentro de la ventana.
      await links.first().focus();
      await page.keyboard.press("Shift+Tab");
      const count = await links.count();
      for (let i = 0; i < count; i++) {
        const link = links.nth(i);
        await page.keyboard.press("Tab");
        await expect(link).toBeFocused();
        const ring = await link.evaluate((el) => {
          const st = getComputedStyle(el);
          const r = el.getBoundingClientRect();
          const w = parseFloat(st.outlineWidth) + parseFloat(st.outlineOffset || "0");
          return {
            visible: st.outlineStyle !== "none" && parseFloat(st.outlineWidth) > 0,
            inside: r.left - w >= 0 && r.right + w <= window.innerWidth,
          };
        });
        expect(ring, `anillo de ${await link.textContent()}`).toEqual({ visible: true, inside: true });
      }
    });

    test("filtro: el elegido se distingue sin color, con la marca (Cal3)", async ({ page }) => {
      await openCalendar(page);
      const nav = page.locator(MAIN).getByRole("navigation", { name: t.filterLabel });
      // Se entra por la dirección del enlace (un clic antes de hidratar a veces no navega en escritorio).
      await expect(nav.getByRole("link", { name: es.filters.tv, exact: true })).toHaveAttribute("href", "/es/calendar?type=tv");
      await openCalendar(page, "/es/calendar?type=tv");
      const current = nav.locator('[aria-current="page"]');
      await expect(current).toHaveCount(1);
      await expect(current).toHaveText(es.filters.tv);
      await expect(current.locator("svg")).toHaveCount(1);
      await expect(nav.locator('a:not([aria-current]) svg')).toHaveCount(0);
      // Filtra: las series siguen y la película de TMDB (que no falla nunca) ya no.
      await expect(page.locator(MAIN).getByRole("link", { name: "La casa del dragón" }).first()).toBeAttached();
      await expect(page.locator(MAIN).getByText("Dune: Parte Tres")).toHaveCount(0);
      await expectNoBlockingViolations(page, "Calendario con «Sala», filtrado por series");
    });

    test("«Visto» en una fila «En curso» de hoy: se queda pulsado, el foco no se mueve y «Deshacer» lo deja como estaba (Cal5)", async ({ page }) => {
      await openCalendar(page);
      const upcoming = page.locator(MAIN).getByRole("region", { name: t.upcoming });
      const card = upcoming.locator("[data-sala-card=row]").filter({ has: page.getByRole("link", { name: "La casa del dragón", exact: true }) });
      const mark = card.getByRole("button", { name: new RegExp(`^${t.markSeen}: La casa del dragón`) });
      await expect(mark).toHaveAttribute("aria-pressed", "false");
      // Fuera del enlace, y nada de botones en lo pendiente ni en lo que no ha salido.
      await expect(mark.locator("xpath=ancestor::a")).toHaveCount(0);
      await expect(page.locator(MAIN).getByRole("button", { name: new RegExp(`^${t.markSeen}: Severance`) })).toHaveCount(0);
      // Cal5b: Frieren sale hoy a las 23:30 de Madrid; antes de esa hora, sin «Visto».
      const madrid = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Madrid", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date());
      if (madrid < "23:29") {
        await expect(page.locator(MAIN).getByRole("button", { name: new RegExp(`^${t.markSeen}: 葬送のフリーレン`) })).toHaveCount(0);
      }
      const saved = page.waitForRequest((r) => r.url().endsWith("/api/library") && r.method() === "POST");
      // Antes de hidratar, Enter no hace nada: se repite solo mientras siga sin pulsar.
      await expect(async () => {
        if ((await mark.getAttribute("aria-pressed")) !== "true") {
          await mark.focus();
          await page.keyboard.press("Enter");
        }
        await expect(mark).toHaveAttribute("aria-pressed", "true", { timeout: 2000 });
      }).toPass({ timeout: 15000 });
      await expect(mark).toBeFocused();
      // Solo el progreso del episodio, sin tocar el estado ni otros campos.
      const body = (await saved).postDataJSON();
      expect(body.status).toBe("in_progress");
      expect(body.progress).toMatchObject({ season: 3, episode: 4 });
      expect(body.progress).not.toHaveProperty("chapter");
      const toast = page.getByRole("region", { name: es.media_detail.salaToastRegion });
      await expect(toast).toContainText("Progreso de «La casa del dragón» guardado");
      await expectNoBlockingViolations(page, "Calendario con «Sala», marcado como visto");
      await toast.getByRole("button", { name: es.library.undo }).click();
      await expect(mark).toHaveAttribute("aria-pressed", "false");
      await expect(toast).toContainText("Deshecho. El progreso de «La casa del dragón» queda como estaba.");
    });

    test("en inglés, sin claves sin traducir", async ({ page }) => {
      await openCalendar(page, "/en/calendar");
      await expect(page.locator(MAIN).getByRole("region", { name: "Last 7 days" })).toBeVisible();
      await expectNoRawKeys(page);
    });

    test("cada evento es una tarjeta: toda ella lleva a la ficha, el título con su idioma y el original debajo (Cal2)", async ({ page }) => {
      await openCalendar(page);
      const upcoming = page.locator(MAIN).getByRole("region", { name: t.upcoming });
      // Traducido: el original debajo, fuera del enlace y marcado con su idioma.
      const dragon = upcoming.getByRole("link", { name: "La casa del dragón", exact: true });
      // `has` se busca dentro de cada tarjeta: el localizador va sin la cadena de `upcoming`.
      const dragonCard = upcoming.locator("[data-sala-card=row]").filter({ has: page.getByRole("link", { name: "La casa del dragón", exact: true }) });
      await expect(dragonCard.locator('p[lang="en"]')).toHaveText("House of the Dragon");
      await expect(dragon).not.toContainText("House of the Dragon");
      // El título es el original (inglés en /es): `lang` en el título.
      await expect(upcoming.getByRole("link", { name: "Stranger Things", exact: true }).locator('span[lang="en"]')).toHaveCount(1);
      // K11: toda la tarjeta es el enlace (también el póster), de más de 24 px.
      // En el centro de la ventana: con el filtro en dos líneas (Cal3) puede caer bajo la barra inferior.
      await dragonCard.evaluate((el) => el.scrollIntoView({ block: "center" }));
      const box = (await dragonCard.boundingBox())!;
      expect(box.height).toBeGreaterThanOrEqual(24);
      const hit = await page.evaluate(
        ([x, y]) => document.elementFromPoint(x, y)?.closest("a")?.textContent ?? null,
        [box.x + 8, box.y + box.height / 2]
      );
      expect(hit).toBe("La casa del dragón");
      // Sin el panel ni el póster de hoy.
      await expect(page.locator(MAIN).locator(".rounded-bento")).toHaveCount(0);
      // axe, desde arriba: a media página los filtros quedan bajo la cabecera fija y
      // target-size los da por tapados según dónde caiga el scroll.
      await page.evaluate(() => window.scrollTo(0, 0));
      await expectNoBlockingViolations(page, "Calendario con «Sala», filas");
    });

    test.describe("en otra zona horaria", () => {
      test.use({ timezoneId: "Asia/Tokyo" });

      test("las horas, en la del navegador y con el día si cambia; una nota dice que los días siguen en Madrid (Cal2)", async ({ page }) => {
        await openCalendar(page);
        const main = page.locator(MAIN);
        const times = main.locator("time[data-calendar-time]");
        // AniList y MangaDex dan la hora; si su disyuntor ya se ha abierto en
        // esta ejecución no llegan (ver la cabecera). Sin horas no hay nada
        // que mirar: se dice, no se da por bueno en silencio.
        const n = await times.count();
        test.skip(n === 0, "sin eventos con hora: disyuntor de AniList y MangaDex abierto en esta ejecución");
        for (let i = 0; i < n; i++) {
          const time = times.nth(i);
          await expect(time).toHaveAttribute("data-calendar-time", "local");
          await expect(time).toHaveAttribute("datetime", /^\d{4}-\d{2}-\d{2}T/);
          await expect(time).not.toContainText("Madrid");
        }
        const note = main.locator("[data-calendar-zone-note]");
        await expect(note).toHaveCount(1);
        await expect(note).toContainText("Madrid");
        // 23:30 en Madrid es la mañana siguiente en Tokio: se dice el día.
        const frieren = main.locator("[data-sala-card=row]").filter({ hasText: "葬送のフリーレン" }).first();
        if ((await frieren.count()) > 0) {
          await expect(frieren.locator("time")).toHaveText(/^\S+ \d{1,2}, 07:30$/);
          await expect(frieren.getByRole("link").locator('span[lang="ja"]')).toHaveCount(1);
        }
        await expectNoBlockingViolations(page, "Calendario con «Sala», otra zona horaria");
        await expectNoRawKeys(page);
      });
    });
  });

  test("calendario parcial y recortado: dos avisos, «Reintentar» en el parcial y qué se mira en el recortado, sin región viva", async ({ context, baseURL, page }) => {
    await signInAs(context, baseURL!, CAL_USERS.parcial.id);
    await openCalendar(page);
    const notice = page.locator(`${MAIN} [data-sala-notice="warning"]`);
    await expect(notice).toBeVisible();
    await expect(notice).toContainText(/No hemos podido consultar las fechas de (un título|\d+ títulos)\./);
    await expect(notice.getByRole("link", { name: t.retry })).toHaveAttribute("href", "/es/calendar");
    // Cal4 (K16): qué se mira, qué queda fuera y dónde cambiarlo.
    const info = page.locator(`${MAIN} [data-sala-notice="info"]`);
    await expect(info).toContainText(/Miramos \d+ de tus \d+ títulos: primero lo que estás siguiendo/);
    await expect(info).toContainText("Lo pendiente más antiguo puede no aparecer.");
    await expect(info.getByRole("link", { name: t.libraryCta })).toHaveAttribute("href", "/es/library");
    await expect(page.locator(`${MAIN} [role=status], ${MAIN} [role=alert]`)).toHaveCount(0);
    // Lo consultado sale igual.
    await expect(page.locator(MAIN).getByRole("link", { name: "La casa del dragón" })).toBeVisible();
    await expectHeadingOutline(page);
    await expectNoBlockingViolations(page, "Calendario con «Sala» parcial");
  });

  test("error al leer la biblioteca: bloque de error con h2 y «Reintentar», sin filtro ni promo", async ({ context, baseURL, page }) => {
    await signInAs(context, baseURL!, CAL_USERS.fallo.id);
    await openCalendar(page, "/es/calendar?type=anime");
    const main = page.locator(MAIN);
    await expect(main.locator('[data-sala-block-state="error"]')).toBeVisible();
    await expect(main.getByRole("heading", { level: 2, name: t.loadErrorTitle })).toBeVisible();
    await expect(main.getByText(t.retryLater)).toBeVisible();
    await expect(main.getByRole("link", { name: t.retry })).toHaveAttribute("href", "/es/calendar?type=anime");
    await expect(main.getByRole("navigation")).toHaveCount(0);
    await expect(main.locator("[data-sala-calendar-sources]")).toHaveCount(0);
    const box = await main.getByRole("link", { name: t.retry }).boundingBox();
    expect(box?.height ?? 0).toBeGreaterThanOrEqual(48);
    await expectHeadingOutline(page);
    await expectNoBlockingViolations(page, "Calendario con «Sala»: error total");

    // «Reintentar» recarga la página entera (el foco vuelve al principio).
    await main.getByRole("link", { name: t.retry }).focus();
    await Promise.all([page.waitForEvent("load"), page.keyboard.press("Enter")]);
    await expect(main.getByRole("heading", { level: 2, name: t.loadErrorTitle })).toBeVisible();
    expect(await page.evaluate(() => document.activeElement === document.body)).toBe(true);
  });

  test("ningún título consultado: error, no «Nada a la vista»", async ({ context, baseURL, page }) => {
    await signInAs(context, baseURL!, USER_ID);
    await openCalendar(page);
    const main = page.locator(MAIN);
    await expect(main.getByRole("heading", { level: 2, name: t.failedAllTitle })).toBeVisible();
    await expect(main.getByRole("link", { name: t.retry })).toHaveAttribute("href", "/es/calendar");
    await expect(main.getByText(t.emptyTitle)).toHaveCount(0);
    await expectNoBlockingViolations(page, "Calendario con «Sala»: ningún título consultado");
  });

  test("biblioteca sin nada en curso ni pendiente: bloque neutro con «Descubrir títulos»", async ({ context, baseURL, page }) => {
    await signInAs(context, baseURL!, CAL_USERS.vacio.id);
    await openCalendar(page);
    const main = page.locator(MAIN);
    await expect(main.locator('[data-sala-block-state="neutral"]')).toBeVisible();
    await expect(main.getByRole("heading", { level: 2, name: t.emptyLibraryTitle })).toBeVisible();
    await expect(main.getByRole("link", { name: t.emptyLibraryCta })).toHaveAttribute("href", "/es/discover");
    await expectNoRawKeys(page);
    await expectNoBlockingViolations(page, "Calendario con «Sala»: biblioteca vacía");
  });
});
