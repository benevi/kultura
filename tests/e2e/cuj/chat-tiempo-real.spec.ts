// Chat en tiempo real con dos navegadores contra Supabase local (fase 8.5 C6).
// B tiene la conversación abierta ANTES de que A escriba: el mensaje tiene que
// llegarle sin recargar. Así se prueba C12 (el canal se une con el token de la
// sesión, no como `anon`, y no se queda sordo) en la conversación de hoy y en
// la de «Sala», y en «Sala» también el borrado en vivo.
import type { Locator, Page } from "@playwright/test";
import { test, expect } from "./fixtures";
import { admin, createUser, uniq, type TestUser } from "./_db";
import { makeFriends, pageFor } from "./_social";

/** Conversación entre dos amigos con sus dos miembros, creada en la base (par ordenado). */
async function conversationBetween(a: TestUser, b: TestUser): Promise<string> {
  const [low, high] = [a.id, b.id].sort();
  const { data, error } = await admin.from("conversations").insert({ user_low: low, user_high: high }).select("id").single();
  if (error || !data) throw new Error(`conversation: ${error?.message}`);
  const id = data.id as string;
  const { error: membersError } = await admin.from("conversation_members").insert([
    { conversation_id: id, user_id: a.id },
    { conversation_id: id, user_id: b.id },
  ]);
  if (membersError) throw new Error(`conversation_members: ${membersError.message}`);
  return id;
}

/**
 * Escribe y envía. Si el texto llega antes de que React hidrate el
 * compositor, el campo lo enseña pero el estado sigue vacío y «Enviar» se
 * queda desactivado (`!text.trim()`): se vuelve a escribir hasta que React lo
 * ve (CI de #379, 3-12; ver docs/tests-intermitentes.md).
 */
async function send(page: Page, textbox: Locator, msg: string) {
  const button = page.getByRole("button", { name: "Enviar" });
  await expect(async () => {
    await textbox.fill(msg);
    await expect(button).toBeEnabled({ timeout: 1_000 });
  }).toPass({ timeout: 15_000 });
  await button.click();
}

async function withSala(page: Page) {
  const url = new URL(process.env.E2E_BASE_URL!);
  await page.context().addCookies([
    { name: "kultura_sala_prueba", value: "1", domain: url.hostname, path: "/", httpOnly: true, sameSite: "Lax" },
  ]);
}

test("conversación de hoy: B, ya dentro, recibe lo que A escribe sin recargar (C12)", async ({ browser }) => {
  const a = await createUser("rta");
  const b = await createUser("rtb");
  await makeFriends(a, b);
  const conversation = await conversationBetween(a, b);
  const pageA = await pageFor(browser, a);
  const pageB = await pageFor(browser, b);

  // B entra directo (como desde un aviso) y espera.
  await pageB.goto(`/es/chat/${conversation}`);
  await expect(pageB.getByRole("log")).toBeVisible();

  await pageA.goto(`/es/chat/${conversation}`);
  const msg = `Hola ${uniq()}`;
  await send(pageA, pageA.getByRole("textbox", { name: "Mensaje" }), msg);
  await expect(pageA.getByRole("log").getByText(msg)).toBeVisible();

  await expect(pageB.getByRole("log").getByText(msg)).toBeVisible({ timeout: 15_000 });

  await pageA.context().close();
  await pageB.context().close();
});

test("«Sala»: B recibe sin recargar y lo que A borra desaparece también para B", async ({ browser }) => {
  const a = await createUser("rsa");
  const b = await createUser("rsb");
  await makeFriends(a, b);
  const conversation = await conversationBetween(a, b);
  const pageA = await pageFor(browser, a);
  const pageB = await pageFor(browser, b);
  await withSala(pageA);
  await withSala(pageB);

  await pageB.goto(`/es/chat/${conversation}`);
  await expect(pageB.locator("[data-sala-chat-log]")).toBeVisible();

  await pageA.goto(`/es/chat/${conversation}`);
  const msg = `Hola ${uniq()}`;
  await send(pageA, pageA.getByRole("textbox", { name: `Mensaje para @${b.username}` }), msg);
  await expect(pageA.locator("[data-sala-message]").filter({ hasText: msg })).toBeVisible();

  const received = pageB.locator("[data-sala-message]").filter({ hasText: msg });
  await expect(received).toBeVisible({ timeout: 15_000 });
  await expect(pageB.locator("[data-sala-chat-messages-live]")).toHaveText(`@${a.username}: ${msg}`);

  // A lo borra (en la base, como lo haría su «Eliminar»): a B se le va en vivo.
  const { error } = await admin.from("messages").delete().eq("conversation_id", conversation).eq("content", msg);
  expect(error).toBeNull();
  await expect(received).toHaveCount(0, { timeout: 15_000 });
  await expect(pageB.locator("[data-sala-chat-messages-live]")).toHaveText("Se ha borrado un mensaje.");

  await pageA.context().close();
  await pageB.context().close();
});
