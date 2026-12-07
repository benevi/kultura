/**
 * Fase 8.5: nadie manda solicitudes de amistad a la demo
 * (20261231000011_demo_sin_solicitudes.sql) contra el proyecto Supabase de
 * TEST. Se salta sin las variables SUPABASE_TEST_*.
 *
 * - Una cuenta normal no puede mandar una solicitud a una cuenta demo (42501,
 *   como la RLS); a otra cuenta normal, sí.
 * - Ni el service role crea una amistad entre la demo y una cuenta normal,
 *   tampoco aceptada (el enlace de invitación copiado desde la demo); entre
 *   cuentas demo, sí (los amigos de ejemplo).
 * - La sesión demo solo ve amistades aceptadas: una solicitud pendiente que
 *   ya existía (de antes de la migración) no la ve; quien la mandó, sí.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  adminClient,
  configured,
  createUser,
  deleteCreatedUsers,
  makeFriends,
  signInAgain,
  type TestUser,
} from "./helpers";

describe.skipIf(!configured)("La demo no recibe solicitudes de amistad (proyecto de test)", () => {
  let sender: TestUser;
  let other: TestUser;
  let demo: TestUser;
  let demoFriend: TestUser;

  beforeAll(async () => {
    sender = await createUser("dreq-sender");
    other = await createUser("dreq-other");
    demo = await createUser("dreq-demo", { demo: true });
    demoFriend = await createUser("dreq-dfriend", { demo: true });
    await makeFriends(demoFriend, demo);
  });

  afterAll(deleteCreatedUsers);

  it("una cuenta normal no puede mandar una solicitud a la demo", async () => {
    const { data, error } = await sender.client
      .from("friendships")
      .insert({ requester_id: sender.id, receiver_id: demo.id, status: "pending" })
      .select("id");
    expect(error?.code).toBe("42501");
    expect(error?.message).toContain("friend request not allowed");
    expect(data).toBeNull();
    const { data: rows } = await adminClient()
      .from("friendships")
      .select("id")
      .eq("requester_id", sender.id)
      .eq("receiver_id", demo.id);
    expect(rows).toHaveLength(0);
  });

  it("a otra cuenta normal, sí", async () => {
    const { error } = await sender.client
      .from("friendships")
      .insert({ requester_id: sender.id, receiver_id: other.id, status: "pending" });
    expect(error).toBeNull();
  });

  it("ni el service role crea una amistad entre la demo y una cuenta normal", async () => {
    const admin = adminClient();
    for (const row of [
      { requester_id: other.id, receiver_id: demo.id, status: "pending" },
      // Invitación: la crea aceptada quien se registra con el enlace de la demo.
      { requester_id: demo.id, receiver_id: other.id, status: "accepted" },
    ]) {
      const { error } = await admin.from("friendships").insert(row);
      expect(error?.code).toBe("42501");
      expect(error?.message).toContain("friend request not allowed");
    }
  });

  it("la demo ve sus amistades aceptadas", async () => {
    const { data, error } = await demo.client.from("friendships").select("id, status");
    expect(error).toBeNull();
    expect(data).toEqual([expect.objectContaining({ status: "accepted" })]);
  });

  it("una solicitud pendiente anterior no la ve la demo; quien la mandó, sí", async () => {
    // Solicitud a una cuenta normal que después pasa a ser demo (como una
    // solicitud de antes de la migración).
    const late = await createUser("dreq-late");
    const { error: insertError } = await sender.client
      .from("friendships")
      .insert({ requester_id: sender.id, receiver_id: late.id, status: "pending" });
    expect(insertError).toBeNull();
    const { error: metaError } = await adminClient().auth.admin.updateUserById(late.id, {
      app_metadata: { demo: true },
    });
    expect(metaError).toBeNull();
    const lateDemo = await signInAgain(late);

    const { data: seenByDemo, error } = await lateDemo.client.from("friendships").select("id");
    expect(error).toBeNull();
    expect(seenByDemo).toHaveLength(0);
    const { data: seenBySender } = await sender.client
      .from("friendships")
      .select("id")
      .eq("receiver_id", late.id);
    expect(seenBySender).toHaveLength(1);
  });
});
