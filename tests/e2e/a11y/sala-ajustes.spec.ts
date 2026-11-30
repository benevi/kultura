/**
 * Ajustes con «Sala» (fase 8.5 A1): el armazón con un `h2` por sección en el
 * orden acordado (Perfil · Cuenta · Preferencias · Plataformas · Privacidad ·
 * Avisos · Tus datos · Eliminar cuenta), el Perfil con su «Guardar perfil»
 * (solo lo que cambió, «Cambiar a @nuevo» antes de guardar un nombre nuevo,
 * aviso al salir con cambios), y el idioma y la visibilidad, que se guardan al
 * momento. La red arranca con `SALA_AJUSTES=prueba` (`env.cjs`) y este spec
 * entra con la cookie de prueba; con `SALA_AJUSTES=1` también pasa (salvo el
 * caso «sin cookie»).
 *
 * `PATCH /api/settings` se contesta aquí (no se cambian los datos del
 * simulado entre pruebas): se mira qué se envía. Las secciones que siguen con
 * A2: idioma, escala de notas, plataformas y privacidad en «Sala». A3: Avisos.
 * A4: Tus datos (el texto de exportar) y Eliminar cuenta (resumen anunciado,
 * confirmar bloqueado hasta que llega, contraseña vacía = «falta»). El borrado
 * no llega nunca a la red: `DELETE /api/account` se contesta aquí.
 */
import { test, expect, type BrowserContext, type Page, type Request } from "@playwright/test";
import { expectNoBlockingViolations, expectNoHorizontalScroll, isolateNetwork, open, signIn, walkTab } from "./helpers";
import es from "../../../messages/es.json";

const SETTINGS = "[data-sala-settings]";

async function salaCookie(context: BrowserContext, baseURL: string) {
  await context.addCookies([
    { name: "kultura_sala_prueba", value: "1", domain: new URL(baseURL).hostname, path: "/", httpOnly: true, sameSite: "Lax" },
  ]);
}

/** Contesta los `PATCH /api/settings` con éxito y guarda lo que se envió. */
async function fakeSettingsApi(page: Page) {
  const sent: Record<string, unknown>[] = [];
  await page.route("**/api/settings", async (route) => {
    const request: Request = route.request();
    if (request.method() !== "PATCH") return route.fallback();
    sent.push(request.postDataJSON());
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ data: null }) });
  });
  return sent;
}

async function openSettings(page: Page, path = "/es/settings") {
  await open(page, path);
  await expect(page.locator(SETTINGS)).toBeVisible();
}

test.beforeEach(async ({ context, baseURL }) => {
  await isolateNetwork(context);
  await signIn(context, baseURL!);
});

test.describe("sin la cookie de prueba", () => {
  test.skip(process.env.SALA_AJUSTES === "1", "con SALA_AJUSTES=1 la ven todos");

  test("los Ajustes de hoy, sin «Sala» ni sus hojas", async ({ page }) => {
    await open(page, "/es/settings");
    await expect(page.locator(SETTINGS)).toHaveCount(0);
    await expect(page.getByRole("button", { name: es.settings.save })).toBeVisible();
    const salaSheets = await page.$$eval('link[rel="stylesheet"]', (links) =>
      links.map((l) => (l as HTMLLinkElement).href).filter((href) => /sala/i.test(href))
    );
    expect(salaSheets, "hojas de «Sala» en los Ajustes de hoy").toEqual([]);
  });
});

test.describe("con la cookie de prueba", () => {
  test.beforeEach(async ({ context, baseURL }) => {
    await salaCookie(context, baseURL!);
  });

  test("un h1 y un h2 por sección, en orden, y axe sin bloqueos", async ({ page }) => {
    await openSettings(page);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(es.settings.title);
    const h2 = (await page.locator(`${SETTINGS} h2`).allTextContents()).map((s) => s.trim());
    // Las de la red: sin correo semanal ni push (apagados), con plataformas y visibilidad.
    expect(h2).toEqual([
      es.settings.profile,
      es.settings.sala.sections.account,
      es.settings.preferences,
      es.settings.sala.sections.platforms,
      es.settings.privacy,
      es.settings.sala.sections.data,
      es.settings.deleteAccount,
    ]);
    // Sin el botón de abajo de antes: cada cosa se guarda en su sitio.
    await expect(page.getByRole("button", { name: es.settings.save })).toHaveCount(0);
    await expectNoBlockingViolations(page, "Ajustes con «Sala»");
  });

  for (const width of [320, 375]) {
    test(`reflow a ${width} px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      await openSettings(page);
      await expectNoHorizontalScroll(page, width);
    });
  }

  test("teclado: el perfil se recorre entero y cada parada se ve", async ({ page }) => {
    await openSettings(page);
    const stops = await walkTab(page, 80);
    // `walkTab` nombra por `aria-label` o texto: los campos van por su etiqueta.
    expect(stops.some((s) => s.tag === "textarea"), "parada en la bio").toBe(true);
    expect(stops.some((s) => s.tag === "input"), "parada en el nombre y los radios").toBe(true);
    expect(stops.some((s) => s.name.includes(es.settings.sala.saveProfile)), "parada en «Guardar perfil»").toBe(true);
    const hidden = stops.filter((s) => !s.visible || !s.indicator);
    expect(hidden, "paradas sin foco visible").toEqual([]);
  });

  test("«Guardar perfil» manda solo lo que cambió y lo dice en la sección", async ({ page }) => {
    const sent = await fakeSettingsApi(page);
    await openSettings(page);
    await page.getByRole("textbox", { name: es.settings.bio }).fill("  Leo de todo  ");
    await page.getByRole("button", { name: es.settings.sala.saveProfile }).click();
    await expect(page.locator('[data-sala-settings-notice="profile"]')).toContainText(es.settings.sala.profileSaved);
    expect(sent).toEqual([{ bio: "Leo de todo" }]);
  });

  test("el color se elige con flechas y se guarda", async ({ page }) => {
    const sent = await fakeSettingsApi(page);
    await openSettings(page);
    const group = page.getByRole("group", { name: es.settings.sala.avatarColor });
    const checked = group.getByRole("radio", { checked: true });
    await checked.focus();
    await page.keyboard.press("ArrowRight");
    const chosen = await group.getByRole("radio", { checked: true }).getAttribute("value");
    await page.getByRole("button", { name: es.settings.sala.saveProfile }).click();
    await expect(page.locator('[data-sala-settings-notice="profile"]')).toContainText(es.settings.sala.profileSaved);
    expect(sent).toEqual([{ avatar_color: chosen }]);
  });

  test("un nombre nuevo pide «Cambiar a @nuevo» y avisa de los enlaces", async ({ page }) => {
    const sent = await fakeSettingsApi(page);
    await openSettings(page);
    const field = page.getByRole("textbox", { name: es.settings.username });
    await expect(field).toHaveAccessibleDescription(new RegExp(es.settings.sala.usernameLinks.slice(0, 30)));
    await field.fill("a11y_nuevo");
    await page.getByRole("button", { name: es.settings.sala.saveProfile }).click();
    const dialog = page.getByRole("alertdialog");
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText("@a11y_tester");
    // El foco empieza en lo seguro: mantener el nombre.
    await expect(dialog.getByRole("button", { name: "Mantener @a11y_tester" })).toBeFocused();
    await expectNoBlockingViolations(page, "Ajustes con «Sala»: cambiar el nombre");
    await dialog.getByRole("button", { name: "Cambiar a @a11y_nuevo" }).click();
    await expect(page.locator('[data-sala-settings-notice="profile"]')).toContainText(es.settings.sala.profileSaved);
    expect(sent).toEqual([{ username: "a11y_nuevo" }]);
  });

  test("con el perfil sin guardar, salir por un enlace pregunta", async ({ page }) => {
    await openSettings(page);
    await page.getByRole("textbox", { name: es.settings.bio }).fill("Sin guardar");
    await page.locator('a[href="/es/home"], a[href$="/home"]').first().click();
    const dialog = page.getByRole("alertdialog");
    await expect(dialog).toContainText(es.settings.sala.unsavedTitle);
    await dialog.getByRole("button", { name: es.settings.sala.unsavedStay }).click();
    await expect(dialog).toHaveCount(0);
    await expect(page).toHaveURL(/\/es\/settings/);
    await expect(page.getByRole("textbox", { name: es.settings.bio })).toHaveValue("Sin guardar");
  });

  test("el idioma pulsado es el de la URL; cambiarlo guarda y cambia la URL", async ({ page }) => {
    const sent = await fakeSettingsApi(page);
    await openSettings(page, "/en/settings");
    await expect(page.locator(`${SETTINGS} button[lang="en"]`)).toHaveAttribute("aria-pressed", "true");
    await page.locator(`${SETTINGS} button[lang="es"]`).click();
    await expect(page).toHaveURL(/\/es\/settings/);
    expect(sent).toEqual([{ preferred_locale: "es" }]);
  });

  test("la visibilidad se guarda al elegirla y lo dice", async ({ page }) => {
    const sent = await fakeSettingsApi(page);
    await openSettings(page);
    await page.getByRole("radio", { name: new RegExp(es.settings.visibility.private) }).check();
    await expect(page.locator('[data-sala-settings-notice="privacy"]')).toContainText(es.settings.visibility.private);
    expect(sent).toEqual([{ library_visibility: "private" }]);
  });

  test("el idioma: grupo de «Sala» con ayuda, cada botón en su idioma", async ({ page }) => {
    await openSettings(page);
    const group = page.getByRole("group", { name: es.settings.language });
    await expect(group).toHaveAccessibleDescription(es.settings.sala.languageHint);
    await expect(group.getByRole("button", { name: "English" })).toHaveAttribute("lang", "en");
  });

  test("la escala de notas: radios de «Sala» y se guarda sola", async ({ page }) => {
    const sent: unknown[] = [];
    await page.route("**/api/library/prefs", async (route) => {
      sent.push(route.request().postDataJSON());
      await route.fulfill({ status: 200, contentType: "application/json", body: '{"data":{"ratingScale":"ten"}}' });
    });
    await openSettings(page);
    const group = page.getByRole("radiogroup", { name: es.settings.ratingScale });
    const other = group.getByRole("radio", { checked: false });
    const value = await other.getAttribute("value");
    await other.check();
    await expect(page.locator('[data-sala-settings-notice="rating-scale"]')).toContainText(es.settings.ratingScaleSaved);
    expect(sent).toEqual([{ ratingScale: value }]);
  });

  test("plataformas: catálogo, casillas de 48 px y guardado solo", async ({ page }) => {
    const sent: Record<string, unknown>[] = [];
    await page.route("**/api/settings/platforms", async (route) => {
      sent.push(route.request().postDataJSON());
      await route.fulfill({ status: 200, contentType: "application/json", body: '{"data":null}' });
    });
    await openSettings(page);
    const section = page.getByRole("region", { name: es.settings.sala.sections.platforms });
    await expect(section.getByRole("combobox", { name: es.platforms.region })).toBeVisible();
    const box = section.getByRole("checkbox").first();
    const height = await box.evaluate((el) => (el.closest("label") as HTMLElement).getBoundingClientRect().height);
    expect(height).toBeGreaterThanOrEqual(44);
    const was = await box.isChecked();
    await box.focus();
    await page.keyboard.press("Space");
    await expect(box).toBeChecked({ checked: !was });
    await expect(page.locator('[data-sala-settings-notice="platforms"]')).toContainText(es.platforms.saved);
    expect(sent).toHaveLength(1);
    await expectNoBlockingViolations(page, "Ajustes con «Sala»: plataformas", '[data-sala-settings-section="platforms"]');
  });

  test("privacidad: si no se puede guardar, vuelve a la de antes", async ({ page }) => {
    await page.route("**/api/settings", (route) =>
      route.request().method() === "PATCH"
        ? route.fulfill({ status: 500, contentType: "application/json", body: '{"error":{"code":"internal"}}' })
        : route.fallback()
    );
    await openSettings(page);
    const group = page.getByRole("radiogroup", { name: es.settings.libraryVisibility });
    await expect(group.getByRole("radio", { name: es.settings.visibility.friends })).toBeChecked();
    await group.getByRole("radio", { name: es.settings.visibility.private }).check();
    await expect(page.locator('[data-sala-settings-notice="privacy"]')).toContainText(es.settings.sala.visibilityError);
    await expect(group.getByRole("radio", { name: es.settings.visibility.friends })).toBeChecked();
  });

  test.describe("Avisos (A3): push simulado como en `push-offer.spec.ts`", () => {
    const KEY = "BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4";
    test.beforeEach(async ({ context }) => {
      await context.addInitScript(() => {
        const registration = { active: {}, pushManager: { getSubscription: async () => null, subscribe: async () => null } };
        Object.defineProperty(navigator, "serviceWorker", {
          configurable: true,
          value: { getRegistration: async () => registration, ready: Promise.resolve(registration), register: async () => registration, addEventListener() {} },
        });
        const w = window as unknown as Record<string, unknown>;
        if (!("PushManager" in w)) w.PushManager = function PushManager() {};
        w.Notification = { permission: "default", requestPermission: async () => "default" };
      });
      await context.route("**/api/push/status", (route) =>
        route.fulfill({ contentType: "application/json", body: JSON.stringify({ data: { enabled: true, publicKey: KEY, devices: 2, endpointHashes: [] } }) })
      );
    });

    test("sección Avisos con el interruptor de push, «Desactivar en todos» y axe", async ({ page }) => {
      await openSettings(page);
      const section = page.getByRole("region", { name: es.settings.sala.sections.notifications });
      const sw = section.getByRole("switch", { name: es.push.settings.label });
      await expect(sw).not.toBeChecked();
      await expect(sw).toHaveAccessibleDescription(es.push.settings.description);
      await expect(section.getByRole("heading", { level: 3, name: es.push.settings.section })).toBeVisible();
      await expect(section.getByRole("button", { name: es.push.settings.disableAll })).toBeVisible();
      // La fila entera se pulsa: 48 px o más.
      const row = await sw.evaluate((el) => (el.closest("label") as HTMLElement).getBoundingClientRect().height);
      expect(row).toBeGreaterThanOrEqual(48);
      await expectNoBlockingViolations(page, "Ajustes con «Sala»: Avisos", '[data-sala-settings-section="notifications"]');
    });

    test("permiso no dado: lo dice y el interruptor sigue apagado", async ({ page }) => {
      await openSettings(page);
      const sw = page.getByRole("switch", { name: es.push.settings.label });
      await sw.focus();
      await page.keyboard.press("Space");
      await expect(page.locator('[data-sala-settings-notice="push"]')).toContainText(es.push.settings.dismissed);
      await expect(sw).not.toBeChecked();
    });
  });

  test.describe("Tus datos y Eliminar cuenta (A4)", () => {
    test("exportar dice qué incluye; importar y el enlace a otras apps", async ({ page }) => {
      await openSettings(page);
      const section = page.getByRole("region", { name: es.settings.sala.sections.data });
      const exportButton = section.getByRole("button", { name: es.settings.exportData });
      await expect(exportButton).toHaveAccessibleDescription(/conversaciones en las que sigues/);
      await expect(section.getByRole("button", { name: es.settings.sala.importKultura })).toBeVisible();
      await expect(section.getByRole("link", { name: es.settings.sala.importOtherApps })).toHaveAttribute(
        "href",
        "/es/settings/import"
      );
      await expectNoBlockingViolations(page, "Ajustes con «Sala»: Tus datos", '[data-sala-settings-section="data"]');
    });

    test("borrar: el resumen llega después, se anuncia y hasta entonces no se confirma", async ({ page }) => {
      let release: () => void = () => {};
      const gate = new Promise<void>((r) => (release = r));
      const deletes: Request[] = [];
      await page.route("**/api/account", async (route) => {
        const request = route.request();
        if (request.method() === "DELETE") {
          deletes.push(request);
          return route.fulfill({ status: 500, contentType: "application/json", body: JSON.stringify({ error: { code: "internal" } }) });
        }
        if (request.method() !== "GET") return route.fallback();
        await gate;
        return route.fallback();
      });
      await openSettings(page);
      const opener = page.getByRole("button", { name: es.settings.deleteAccount, exact: true });
      await opener.click();
      const dialog = page.getByRole("alertdialog", { name: es.settings.deleteAccountConfirmTitle });
      await expect(dialog).toBeVisible();
      const summary = dialog.locator("[data-sala-settings-delete-summary]");
      await expect(summary).toHaveAttribute("role", "status");
      await expect(summary).toHaveText(es.settings.deleteSummaryLoading);
      const confirm = dialog.getByRole("button", { name: es.settings.deleteAccountConfirmButton });
      await expect(confirm).toBeDisabled();
      // El foco empieza en lo seguro.
      await expect(dialog.getByRole("button", { name: es.settings.deleteAccountCancel })).toBeFocused();
      release();
      await expect(summary).not.toHaveText(es.settings.deleteSummaryLoading);
      await expect(confirm).toBeEnabled();
      await expectNoBlockingViolations(page, "Ajustes con «Sala»: borrar la cuenta", '[role="alertdialog"]');

      // B7: sin contraseña, «falta» (y nada sale a la red).
      const password = dialog.getByLabel(es.settings.deletePasswordLabel);
      if ((await password.count()) > 0) {
        await confirm.click();
        await expect(password).toHaveAccessibleDescription(new RegExp(es.settings.deletePasswordMissing));
        await expect(password).toBeFocused();
        await expect(dialog).not.toContainText(es.settings.deletePasswordWrong);
        expect(deletes).toHaveLength(0);
      }

      await page.keyboard.press("Escape");
      await expect(dialog).toHaveCount(0);
      await expect(opener).toBeFocused();
    });
  });
});
