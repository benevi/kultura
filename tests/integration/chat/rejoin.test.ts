// ============================================================
// KULTURA — Fase 8.5 C0b: volver a escribirse tras salir (contra kultura-test)
// Requiere aplicada `20261231000008_conversation_rejoin.sql`.
// Antes, quien salía no podía volver: el RPC devolvía la conversación sin
// meterle (404 en /chat/<id>) y el que se quedaba no podía escribir.
// ============================================================

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { openConversation, readMessages } from "@/lib/chat/service";
import { adminClient, configured, createUser, deleteCreatedUsers, makeFriends, type TestUser } from "../rls/helpers";

async function open(a: TestUser, b: TestUser) {
  return a.client.rpc("create_conversation_with_members", { target_user_id: b.id });
}

async function leave(u: TestUser, conversation: string): Promise<void> {
  const { error } = await u.client
    .from("conversation_members")
    .delete()
    .eq("conversation_id", conversation)
    .eq("user_id", u.id);
  if (error) throw new Error(`leave: ${error.message}`);
}

async function send(u: TestUser, conversation: string, content: string) {
  return u.client.from("messages").insert({ conversation_id: conversation, sender_id: u.id, content });
}

async function members(conversation: string): Promise<string[]> {
  const { data } = await adminClient().from("conversation_members").select("user_id").eq("conversation_id", conversation);
  return ((data ?? []) as Array<{ user_id: string }>).map((r) => r.user_id).sort();
}

async function unfriend(a: TestUser, b: TestUser): Promise<void> {
  await adminClient()
    .from("friendships")
    .delete()
    .or(`and(requester_id.eq.${a.id},receiver_id.eq.${b.id}),and(requester_id.eq.${b.id},receiver_id.eq.${a.id})`);
}

describe.skipIf(!configured)("chat: volver tras salir (C0b)", () => {
  let ana: TestUser;
  let bea: TestUser;
  let carla: TestUser;
  let dani: TestUser;
  let eva: TestUser;

  beforeAll(async () => {
    ana = await createUser("c0b-ana");
    bea = await createUser("c0b-bea");
    carla = await createUser("c0b-carla");
    dani = await createUser("c0b-dani");
    eva = await createUser("c0b-eva");
    await makeFriends(ana, bea);
    await makeFriends(ana, carla);
    await makeFriends(ana, dani);
    await makeFriends(ana, eva);
  }, 60_000);

  afterAll(deleteCreatedUsers, 60_000);

  it("quien salió vuelve a abrir: la misma conversación, con el historial, y los dos escriben", async () => {
    const { data: conv } = await open(ana, bea);
    expect((await send(bea, conv as string, "antes de salir")).error).toBeNull();
    await leave(ana, conv as string);

    // Por el servicio, como la pantalla.
    const res = await openConversation(ana.client as unknown as SupabaseClient, ana.id, bea.id);
    expect(res.ok && res.value.conversationId).toBe(conv);
    expect(await members(conv as string)).toEqual([ana.id, bea.id].sort());

    const page = await readMessages(ana.client as unknown as SupabaseClient, ana.id, conv as string, undefined);
    expect(page.ok && page.value.messages.map((m) => m.content)).toEqual(["antes de salir"]);
    expect((await send(ana, conv as string, "he vuelto")).error).toBeNull();
    expect((await send(bea, conv as string, "bienvenida")).error).toBeNull();
  });

  it("el que se quedó vuelve a abrir: el otro entra de nuevo y ya se puede escribir", async () => {
    const { data: conv } = await open(ana, carla);
    await leave(carla, conv as string);
    expect((await send(ana, conv as string, "¿hola?")).error).not.toBeNull();

    const { data: again, error } = await open(ana, carla);
    expect(error).toBeNull();
    expect(again).toBe(conv);
    expect(await members(conv as string)).toEqual([ana.id, carla.id].sort());
    expect((await send(ana, conv as string, "¿hola?")).error).toBeNull();
  });

  it("sin amistad, quien salió no vuelve a entrar (not_friends)", async () => {
    const { data: conv } = await open(ana, dani);
    await leave(dani, conv as string);
    await unfriend(ana, dani);

    const { data, error } = await open(dani, ana);
    expect(data).toBeNull();
    expect(error?.code).toBe("P0005");
    expect(await members(conv as string)).toEqual([ana.id]);

    // El que sigue dentro la recibe como antes (la puede leer), sin meter al otro.
    const { data: kept, error: keptError } = await open(ana, dani);
    expect(keptError).toBeNull();
    expect(kept).toBe(conv);
    expect(await members(conv as string)).toEqual([ana.id]);
  });

  it("con un bloqueo, quien salió no vuelve a entrar (mismo error, no revela el bloqueo)", async () => {
    const { data: conv } = await open(ana, eva);
    await leave(ana, conv as string);
    const { error: blockError } = await adminClient().from("blocks").insert({ blocker_id: eva.id, blocked_id: ana.id });
    if (blockError) throw new Error(`block: ${blockError.message}`);

    const { data, error } = await open(ana, eva);
    expect(data).toBeNull();
    expect(error?.code).toBe("P0005");
    expect(await members(conv as string)).toEqual([eva.id]);
  });
});
