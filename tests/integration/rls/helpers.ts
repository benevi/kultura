/**
 * Utilidades de la suite RLS (F-02). Corre contra el proyecto Supabase de TEST,
 * nunca contra producción. Necesita:
 *   SUPABASE_TEST_URL, SUPABASE_TEST_ANON_KEY, SUPABASE_TEST_SERVICE_ROLE_KEY
 *
 * Cada ejecución crea sus propios usuarios (correo `f02-<etiqueta>-<run>@kultura.test`)
 * con el cliente admin y los borra al final; el borrado en cascada de
 * `auth.users` → `public.users` se lleva amistades, grupos, listas y chats.
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { signInWithRetry } from "../login";

export const TEST_URL = process.env.SUPABASE_TEST_URL ?? "";
export const TEST_ANON_KEY = process.env.SUPABASE_TEST_ANON_KEY ?? "";
export const TEST_SERVICE_KEY = process.env.SUPABASE_TEST_SERVICE_ROLE_KEY ?? "";

/** Sin las tres variables la suite se salta (el job de CI comprueba antes que existan). */
export const configured = Boolean(TEST_URL && TEST_ANON_KEY && TEST_SERVICE_KEY);

const RUN = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
const PASSWORD = `F02-${RUN}-Aa1!`;

const noSession = { auth: { persistSession: false, autoRefreshToken: false } };

export function adminClient(): SupabaseClient {
  return createClient(TEST_URL, TEST_SERVICE_KEY, noSession);
}

export function anonClient(): SupabaseClient {
  return createClient(TEST_URL, TEST_ANON_KEY, noSession);
}

export interface TestUser {
  id: string;
  email: string;
  client: SupabaseClient;
}

const created: string[] = [];

export async function createUser(label: string, opts: { demo?: boolean } = {}): Promise<TestUser> {
  const admin = adminClient();
  const email = `f02-${label}-${RUN}@kultura.test`;
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password: PASSWORD,
    email_confirm: true,
    app_metadata: opts.demo ? { demo: true } : {},
  });
  if (error || !data.user) throw new Error(`createUser ${label}: ${error?.message}`);
  created.push(data.user.id);

  const client = anonClient();
  await signInWithRetry(client, email, PASSWORD);
  return { id: data.user.id, email, client };
}

/** Sesión nueva del mismo usuario: recoge un `app_metadata` cambiado por el admin. */
export async function signInAgain(user: TestUser): Promise<TestUser> {
  const client = anonClient();
  await signInWithRetry(client, user.email, PASSWORD);
  return { ...user, client };
}

export async function deleteCreatedUsers(): Promise<void> {
  const admin = adminClient();
  for (const id of created.splice(0)) {
    await admin.auth.admin.deleteUser(id);
  }
}

/** Amistad aceptada creada por el servidor (montaje de los tests). */
export async function makeFriends(a: TestUser, b: TestUser): Promise<void> {
  const { error } = await adminClient()
    .from("friendships")
    .insert({ requester_id: a.id, receiver_id: b.id, status: "accepted" });
  if (error) throw new Error(`makeFriends: ${error.message}`);
}

export async function createGroup(owner: TestUser, isPublic: boolean): Promise<string> {
  // Sin RETURNING, como la app (lib/social/groups.ts): la fila de dueño la
  // crea un disparador AFTER, así que un grupo privado aún no es visible para
  // quien lo crea cuando se comprueba la política SELECT del RETURNING.
  const id = crypto.randomUUID();
  const { error } = await owner.client
    .from("groups")
    .insert({ id, owner_id: owner.id, name: `F02 ${RUN}`, is_public: isPublic });
  if (error) throw new Error(`createGroup: ${error.message}`);
  return id;
}

export async function isMember(groupId: string, userId: string): Promise<boolean> {
  const { data } = await adminClient()
    .from("group_members")
    .select("user_id")
    .eq("group_id", groupId)
    .eq("user_id", userId);
  return (data ?? []).length > 0;
}

/** Bloqueado = error de Postgres/PostgREST o 0 filas afectadas. */
export function blocked(res: { error: unknown; data: unknown }): boolean {
  if (res.error) return true;
  return Array.isArray(res.data) ? res.data.length === 0 : res.data == null;
}
