// ============================================================
// KULTURA — Topes de listas y mensajes en la base (contra kultura-test)
// Requiere aplicada `20261231000014_text_and_volume_limits.sql`.
// ============================================================

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { adminClient, configured, createUser, deleteCreatedUsers, makeFriends, type TestUser } from "../rls/helpers";

describe.skipIf(!configured)("topes de listas y mensajes", () => {
  let ana: TestUser;
  let bea: TestUser;

  beforeAll(async () => {
    ana = await createUser("vol-ana");
    bea = await createUser("vol-bea");
    await makeFriends(ana, bea);
  }, 60_000);

  afterAll(deleteCreatedUsers, 60_000);

  const list = (name: string) => ({ owner_id: ana.id, name, media_type: "movie" });

  it("nombre de lista: 100 caracteres sí, 101 no", async () => {
    expect((await ana.client.from("lists").insert(list("a".repeat(100)))).error).toBeNull();
    expect((await ana.client.from("lists").insert(list("a".repeat(101)))).error?.code).toBe("23514");
  });

  it("listas por persona: hasta 1.000", async () => {
    const { count } = await adminClient().from("lists").select("id", { count: "exact", head: true }).eq("owner_id", ana.id);
    const free = 1000 - (count ?? 0);
    const rows = Array.from({ length: free }, (_, i) => list(`Lista ${i}`));
    expect((await ana.client.from("lists").insert([...rows, list("una de más")])).error?.message).toBe("lists: volume limit");
    expect((await ana.client.from("lists").insert(rows)).error).toBeNull();
    expect((await ana.client.from("lists").insert(list("una de más"))).error?.message).toBe("lists: volume limit");
  }, 30_000);

  it("mensajes: 30 por minuto, con la fecha del servidor; a la otra persona no le afecta", async () => {
    const { data: conv } = await ana.client.rpc("create_conversation_with_members", { target_user_id: bea.id });
    const message = (u: TestUser, content: string, extra = {}) => ({
      conversation_id: conv as string, sender_id: u.id, content, ...extra,
    });
    const old = { created_at: "2020-01-01T00:00:00Z" };
    const sent = await ana.client
      .from("messages")
      .insert(Array.from({ length: 30 }, (_, i) => message(ana, `m${i}`, old)))
      .select("created_at");
    expect(sent.error).toBeNull();
    expect(sent.data!.every((m) => m.created_at > "2026")).toBe(true);
    expect((await ana.client.from("messages").insert(message(ana, "otro", old))).error?.message).toBe("messages: volume limit");
    expect((await bea.client.from("messages").insert(message(bea, "hola"))).error).toBeNull();
  }, 30_000);
});
