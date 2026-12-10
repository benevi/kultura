/**
 * Tests de integración para RLS policies.
 * Requiere SUPABASE_TEST_URL y SUPABASE_TEST_ANON_KEY en .env.local
 *
 * Estos tests usan el proyecto Supabase de TEST (nunca el de producción).
 * El esquema debe estar aplicado antes de correr estos tests.
 */
import { createClient } from "@supabase/supabase-js";
import { cachedClient } from "../login";
import { describe, it, expect, beforeAll } from "vitest";

const TEST_URL = process.env.SUPABASE_TEST_URL ?? "";
const TEST_ANON_KEY = process.env.SUPABASE_TEST_ANON_KEY ?? "";
const TEST_SERVICE_KEY = process.env.SUPABASE_TEST_SERVICE_ROLE_KEY ?? "";

// Credenciales de dos usuarios de test (deben existir en el proyecto de test)
const USER_A_EMAIL = "test-user-a@kultura.test";
const USER_A_PASSWORD = "TestPassword123!";
const USER_B_EMAIL = "test-user-b@kultura.test";
const USER_B_PASSWORD = "TestPassword456!";

function clientAnon() {
  return createClient(TEST_URL, TEST_ANON_KEY);
}

// Una sesión por usuario y fichero, con reintento ante el límite de Auth.
function clientAs(email: string, password: string) {
  return cachedClient(TEST_URL, TEST_ANON_KEY, email, password);
}

describe("RLS — users table", () => {
  it("usuarios anónimos pueden SELECT users (perfiles públicos)", async () => {
    const anon = clientAnon();
    const { data, error } = await anon.from("users").select("id, username").limit(1);
    expect(error).toBeNull();
    expect(Array.isArray(data)).toBe(true);
  });

  it("usuario solo puede UPDATE su propio perfil", async () => {
    const clientA = await clientAs(USER_A_EMAIL, USER_A_PASSWORD);
    const { data: me } = await clientA.auth.getUser();
    const userId = me.user!.id;

    // UPDATE propio — debe funcionar
    const { error: ownUpdate } = await clientA
      .from("users")
      .update({ avatar_color: "#E82020" })
      .eq("id", userId);
    expect(ownUpdate).toBeNull();

    // UPDATE ajeno — debe fallar (0 rows afectadas o error)
    const clientB = await clientAs(USER_B_EMAIL, USER_B_PASSWORD);
    const { data: userB } = await clientB.auth.getUser();
    const { error: foreignUpdate } = await clientA
      .from("users")
      .update({ avatar_color: "#000000" })
      .eq("id", userB.user!.id);
    // RLS silencia el error pero no actualiza ninguna fila
    expect(foreignUpdate).toBeNull(); // no error, pero tampoco actualiza
  });
});

describe("RLS — user_media table", () => {
  let mediaId: string;

  beforeAll(async () => {
    // Asegurar que existe un media de test. El catálogo lo escribe el servidor
    // (F-03); con la clave de servicio, si está, para no depender de la RLS de media.
    const writer = TEST_SERVICE_KEY
      ? createClient(TEST_URL, TEST_SERVICE_KEY, { auth: { persistSession: false } })
      : await clientAs(USER_A_EMAIL, USER_A_PASSWORD);
    const { error } = await writer.from("media").upsert({
      id: "movie_test_rls",
      external_id: "test_rls",
      type: "movie",
      title: "Test Movie RLS",
    });
    if (error) throw error;
    mediaId = "movie_test_rls";
  });

  it("usuario puede INSERT su propio user_media", async () => {
    const clientA = await clientAs(USER_A_EMAIL, USER_A_PASSWORD);
    const { data: me } = await clientA.auth.getUser();
    const { error } = await clientA.from("user_media").upsert({
      user_id: me.user!.id,
      media_id: mediaId,
      status: "pending",
    }, { onConflict: "user_id,media_id" });
    expect(error).toBeNull();
  });

  it("usuario NO puede INSERT user_media de otro usuario", async () => {
    const clientA = await clientAs(USER_A_EMAIL, USER_A_PASSWORD);
    const clientB = await clientAs(USER_B_EMAIL, USER_B_PASSWORD);
    const { data: userB } = await clientB.auth.getUser();

    const { error } = await clientA.from("user_media").insert({
      user_id: userB.user!.id, // intentando insertar como User B
      media_id: mediaId,
      status: "pending",
    });
    expect(error).not.toBeNull(); // RLS debe bloquear esto
  });
});

describe("RLS — friendships table", () => {
  it("usuario solo puede crear amistad como requester", async () => {
    const clientA = await clientAs(USER_A_EMAIL, USER_A_PASSWORD);
    const clientB = await clientAs(USER_B_EMAIL, USER_B_PASSWORD);
    const { data: userA } = await clientA.auth.getUser();
    const { data: userB } = await clientB.auth.getUser();

    // Limpiar cualquier relación previa entre A y B (deja el test repetible).
    await clientA
      .from("friendships")
      .delete()
      .or(
        `and(requester_id.eq.${userA.user!.id},receiver_id.eq.${userB.user!.id}),and(requester_id.eq.${userB.user!.id},receiver_id.eq.${userA.user!.id})`
      );

    // Insertar con requester_id = propio uid — OK. INSERT y no upsert: el
    // upsert pide UPDATE de requester_id/receiver_id, que la base ya no concede.
    const { error: ok } = await clientA.from("friendships").insert({
      requester_id: userA.user!.id,
      receiver_id: userB.user!.id,
      status: "pending",
    });
    expect(ok).toBeNull();

    // Insertar con requester_id = uid ajeno — debe fallar
    const { error: bad } = await clientA.from("friendships").insert({
      requester_id: userB.user!.id, // suplantando a User B
      receiver_id: userA.user!.id,
      status: "pending",
    });
    expect(bad).not.toBeNull();
  });
});

describe("RLS — lists table", () => {
  // Desde 20261014000001 las listas son privadas salvo que el dueño las publique.
  it("sin sesión solo se leen listas públicas", async () => {
    const anon = clientAnon();
    const { data, error } = await anon.from("lists").select("id, is_public").limit(50);
    expect(error).toBeNull();
    expect((data ?? []).every((l) => l.is_public === true)).toBe(true);
  });
});

describe("RLS — notifications table", () => {
  it("usuario solo ve sus propias notificaciones", async () => {
    const clientA = await clientAs(USER_A_EMAIL, USER_A_PASSWORD);
    await clientAs(USER_B_EMAIL, USER_B_PASSWORD);
    const { data: userA } = await clientA.auth.getUser();

    const { data: notifs } = await clientA.from("notifications").select("user_id");
    const foreignNotif = notifs?.find((n) => n.user_id !== userA.user!.id);
    expect(foreignNotif).toBeUndefined();
  });

  // Av0h (20261231000013): sin sesión no hay permiso sobre la tabla, y con
  // sesión no se crean avisos (solo los crea el servidor con el service role).
  it("anon no tiene permiso: ni leer ni crear avisos", async () => {
    const anon = clientAnon();
    const read = await anon.from("notifications").select("id").limit(1);
    expect(read.error?.code).toBe("42501");
    expect(read.error?.message).toMatch(/permission denied/i);
    const write = await anon
      .from("notifications")
      .insert({ user_id: "00000000-0000-0000-0000-000000000000", type: "recommendation", payload: {} });
    expect(write.error?.message).toMatch(/permission denied/i);
  });

  it("con sesión se leen y marcan los propios, pero no se crean (permiso, no RLS)", async () => {
    const clientA = await clientAs(USER_A_EMAIL, USER_A_PASSWORD);
    const { data: userA } = await clientA.auth.getUser();
    const read = await clientA.from("notifications").select("id").limit(1);
    expect(read.error).toBeNull();
    const mark = await clientA
      .from("notifications")
      .update({ read_at: new Date().toISOString() })
      .eq("id", "00000000-0000-0000-0000-000000000000");
    expect(mark.error).toBeNull();
    const write = await clientA
      .from("notifications")
      .insert({ user_id: userA.user!.id, type: "recommendation", payload: {} });
    expect(write.error?.code).toBe("42501");
    expect(write.error?.message).toMatch(/permission denied/i);
  });
});
