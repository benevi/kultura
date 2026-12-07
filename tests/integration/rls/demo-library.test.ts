/**
 * Fase 8.5 En0c (Q8 = a) contra el proyecto Supabase de TEST, con
 * 20261231000010_en0c_demo_sin_bibliotecas_publicas.sql aplicada. Se salta sin
 * las variables SUPABASE_TEST_*.
 *
 * La demo (`app_metadata.demo = true`) la abre cualquiera sin cuenta: no lee
 * bibliotecas ajenas en «Cualquiera con cuenta» ('public'). Una cuenta normal
 * sí. La demo sigue leyendo su propia biblioteca y la de sus amigos aceptados.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  adminClient,
  configured,
  createUser,
  deleteCreatedUsers,
  makeFriends,
  type TestUser,
} from "./helpers";

const MEDIA = "movie_en0c_lib";

describe.skipIf(!configured)("En0c: la demo y las bibliotecas «Cualquiera con cuenta» (proyecto de test)", () => {
  let owner: TestUser;
  let friendOwner: TestUser;
  let normal: TestUser;
  let demo: TestUser;

  beforeAll(async () => {
    owner = await createUser("en0c-owner");
    // Amigo de ejemplo de la demo: también es demo (como en scripts/seed-demo.ts;
    // una amistad entre demo y una cuenta normal no se puede crear, 000011).
    friendOwner = await createUser("en0c-fowner", { demo: true });
    normal = await createUser("en0c-normal");
    demo = await createUser("en0c-demo", { demo: true });
    const admin = adminClient();
    const { error: mediaError } = await admin
      .from("media")
      .upsert({ id: MEDIA, external_id: "en0c_lib", type: "movie", title: "En0c" });
    if (mediaError) throw new Error(mediaError.message);
    // La demo no escribe (demo_no_*): su fila y su amistad las pone el admin.
    const rows = [owner, friendOwner, demo].map((u) => ({
      user_id: u.id,
      media_id: MEDIA,
      status: "completed",
      rating10: 8,
    }));
    const { error: libError } = await admin.from("user_media").upsert(rows, { onConflict: "user_id,media_id" });
    if (libError) throw new Error(libError.message);
    const { error: visError } = await admin.from("users").update({ library_visibility: "public" }).eq("id", owner.id);
    if (visError) throw new Error(visError.message);
    await makeFriends(friendOwner, demo);
  });

  afterAll(async () => {
    await deleteCreatedUsers();
    await adminClient().from("media").delete().eq("id", MEDIA);
  });

  it("una cuenta normal lee la biblioteca 'public' ajena", async () => {
    const { data, error } = await normal.client.from("user_media").select("media_id").eq("user_id", owner.id);
    expect(error).toBeNull();
    expect(data).toHaveLength(1);
    const { data: can } = await normal.client.rpc("can_read_library", { p_owner: owner.id });
    expect(can).toBe(true);
  });

  it("la demo no lee la biblioteca 'public' ajena, ni por la tabla ni por rpc", async () => {
    const { data, error } = await demo.client.from("user_media").select("media_id").eq("user_id", owner.id);
    expect(error).toBeNull();
    expect(data).toHaveLength(0);
    const { data: can } = await demo.client.rpc("can_read_library", { p_owner: owner.id });
    expect(can).toBe(false);
  });

  it("la demo sigue leyendo su propia biblioteca y la de un amigo aceptado ('friends' y 'public')", async () => {
    const { data: own } = await demo.client.from("user_media").select("media_id").eq("user_id", demo.id);
    expect(own).toHaveLength(1);
    const { data: byFriend } = await demo.client.from("user_media").select("media_id").eq("user_id", friendOwner.id);
    expect(byFriend).toHaveLength(1);
    const { error } = await adminClient().from("users").update({ library_visibility: "public" }).eq("id", friendOwner.id);
    expect(error).toBeNull();
    const { data: byPublicFriend } = await demo.client
      .from("user_media")
      .select("media_id")
      .eq("user_id", friendOwner.id);
    expect(byPublicFriend).toHaveLength(1);
  });
});
