// CUJ 2 · Entrar (F3-1): login por el formulario real contra Supabase local;
// la sesión abre la app y sobrevive a una recarga; una contraseña mala no.
import { test, expect } from "./fixtures";
import { admin, createUser, login, passwordField } from "./_db";

test("entrar: con su contraseña abre la app y la sesión persiste", async ({ page }) => {
  const user = await createUser("entra");
  await login(page, user);

  await page.goto("/es/library");
  await expect(page).toHaveURL(/\/es\/library/);
  await page.reload();
  await expect(page).toHaveURL(/\/es\/library/);
});

test("entrar: contraseña incorrecta muestra el error y no entra", async ({ page }) => {
  const user = await createUser("malapass");
  await page.goto("/es/login");
  await page.getByLabel("Correo electrónico").fill(user.email);
  await passwordField(page).fill("no-es-la-buena-123");
  await page.locator("form button[type=submit]").click();

  // En el formulario: Next también pinta un role=alert (anunciador de rutas).
  await expect(page.locator("form [role=alert]")).toHaveText(/Correo o contraseña incorrectos/);
  await expect(page).toHaveURL(/\/es\/login/);
});

test("entrar: sin sesión, la app manda al login", async ({ page }) => {
  await page.goto("/es/library");
  await expect(page).toHaveURL(/\/es\/login/);
});

// A11 (En0f): quien entra con contraseña sin haber hecho la bienvenida pasa
// por ella (el callback lo decide en el servidor) y vuelve a su destino.
test("entrar: sin la bienvenida hecha, entrar con contraseña lleva a /welcome", async ({ page }) => {
  const user = await createUser("sinbienv");
  const { error } = await admin.from("account_state").update({ onboarded_at: null }).eq("user_id", user.id);
  if (error) throw new Error(error.message);
  await page.goto(`/es/login?next=${encodeURIComponent("/es/library")}`);
  await page.getByLabel("Correo electrónico").fill(user.email);
  await passwordField(page).fill(user.password);
  await page.locator("form button[type=submit]").click();
  await page.waitForURL(/\/es\/welcome\?next=%2Fes%2Flibrary/, { timeout: 20_000 });
});
