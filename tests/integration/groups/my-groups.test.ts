// ============================================================
// KULTURA — «Mis grupos» e invitaciones pendientes de /groups en «Sala»
// (fase 8.5 G1), contra kultura-test
//
// `getMyGroups` cuenta los miembros con `group_members(count)` dentro del
// grupo, con la sesión y la RLS de verdad: un miembro ve a todos los de su
// grupo, también en un privado. `getPendingGroupInvitations` lee las
// invitaciones pendientes: el nombre de un privado (que no se puede leer antes
// de entrar) sale del aviso; las de alguien con bloqueo no salen.
// ============================================================

import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { adminClient, configured, createGroup, createUser, deleteCreatedUsers, makeFriends, type TestUser } from "../rls/helpers";

const session: { client: SupabaseClient | null } = { client: null };
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => session.client }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => adminClient() }));

import { getMyGroups, getPendingGroupInvitations } from "@/lib/social/groups";
import { inviteFriend } from "@/lib/groups/service";

describe.skipIf(!configured)("grupos: «Mis grupos» y pendientes (proyecto de test)", () => {
  let ana: TestUser; // dueña
  let bea: TestUser;
  let cris: TestUser;
  let open: string;
  let closed: string;

  const as = (u: TestUser) => {
    session.client = u.client;
    return u;
  };

  async function join(u: TestUser, groupId: string) {
    const { error } = await adminClient().from("group_members").insert({ group_id: groupId, user_id: u.id, role: "member" });
    if (error) throw new Error(`join: ${error.message}`);
  }

  beforeAll(async () => {
    ana = await createUser("g1-ana");
    bea = await createUser("g1-bea");
    cris = await createUser("g1-cris");
    open = await createGroup(ana, true);
    closed = await createGroup(ana, false);
    await join(bea, open);
    await join(cris, open);
    await join(bea, closed);
    await makeFriends(ana, cris);
  });

  afterAll(async () => {
    await deleteCreatedUsers();
  });

  it("cuenta a todos los miembros, con el rol de quien mira", async () => {
    as(bea);
    const byId = new Map((await getMyGroups(bea.id)).map((g) => [g.id, g]));
    expect(byId.get(open)).toMatchObject({ role: "member", memberCount: 3, isPublic: true });
    expect(byId.get(closed)).toMatchObject({ role: "member", memberCount: 2, isPublic: false });

    as(ana);
    const owned = new Map((await getMyGroups(ana.id)).map((g) => [g.id, g]));
    expect(owned.get(open)).toMatchObject({ role: "owner", memberCount: 3 });
  });

  it("sin grupos, lista vacía", async () => {
    const solo = await createUser("g1-solo");
    as(solo);
    expect(await getMyGroups(solo.id)).toEqual([]);
  });

  it("una invitación a un privado: el nombre sale del aviso y no se enlaza", async () => {
    as(ana);
    const sent = await inviteFriend(ana.client, ana.id, closed, cris.id);
    expect(sent.ok).toBe(true);

    as(cris);
    const pending = await getPendingGroupInvitations(cris.id);
    expect(pending).toHaveLength(1);
    expect(pending[0]).toMatchObject({
      groupId: closed,
      groupName: expect.stringMatching(/^F02 /),
      readable: false,
      icon: null,
      coverColor: null,
    });
    expect(pending[0].inviter?.username).toBeTruthy();
  });

  it("si hay un bloqueo con quien invitó, no sale", async () => {
    // Bloquear borra la invitación pendiente (`handle_new_block`): en cualquier caso, no sale.
    const { error } = await adminClient().from("blocks").insert({ blocker_id: cris.id, blocked_id: ana.id });
    if (error) throw new Error(`block: ${error.message}`);
    as(cris);
    expect(await getPendingGroupInvitations(cris.id)).toEqual([]);
  });
});
