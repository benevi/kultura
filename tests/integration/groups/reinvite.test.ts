// ============================================================
// KULTURA — Reinvitar a un grupo (fase 8.5 G0b), contra kultura-test
//
// Quien entra por invitación deja su fila `accepted` en group_invitations, y
// UNIQUE (group_id, invitee_id) impedía volver a invitarle tras salir o ser
// expulsado (500). Aquí corre el servicio de verdad (`inviteFriend`,
// `removeMember`) con la sesión del dueño y el cliente admin del proyecto de
// test: sale → se reinvita; sigue siendo miembro → «ya es miembro»;
// pendiente → no se duplica.
// ============================================================

import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  adminClient,
  configured,
  createGroup,
  createUser,
  deleteCreatedUsers,
  isMember,
  makeFriends,
  type TestUser,
} from "../rls/helpers";

// El servicio lee con `createClient()` de servidor (cookies de Next): aquí,
// la sesión de quien actúa. Y el admin, el del proyecto de test.
const session: { client: SupabaseClient | null } = { client: null };
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => session.client }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => adminClient() }));

import { inviteFriend, removeMember } from "@/lib/groups/service";
import { GROUP_ERRORS } from "@/lib/groups/errors";

describe.skipIf(!configured)("grupos: reinvitar tras salir o ser expulsado (proyecto de test)", () => {
  let ana: TestUser; // dueña
  let bea: TestUser;
  let cris: TestUser;
  let group: string;

  const as = (u: TestUser) => {
    session.client = u.client;
    return u;
  };

  async function invitations(userId: string) {
    const { data, error } = await adminClient()
      .from("group_invitations")
      .select("id, status")
      .eq("group_id", group)
      .eq("invitee_id", userId);
    if (error) throw new Error(`invitations: ${error.message}`);
    return data as { id: string; status: string }[];
  }

  async function accept(u: TestUser, invitationId: string) {
    const { error, count } = await u.client
      .from("group_invitations")
      .update({ status: "accepted" }, { count: "exact" })
      .eq("id", invitationId)
      .eq("status", "pending");
    if (error || count !== 1) throw new Error(`accept: ${error?.message ?? count}`);
  }

  beforeAll(async () => {
    ana = await createUser("g0b-ana");
    bea = await createUser("g0b-bea");
    cris = await createUser("g0b-cris");
    await makeFriends(ana, bea);
    await makeFriends(ana, cris);
    group = await createGroup(ana, false);
  });

  afterAll(async () => {
    await deleteCreatedUsers();
  });

  it("invitación pendiente: la segunda no se duplica (409 invitation_pending)", async () => {
    as(ana);
    const first = await inviteFriend(ana.client, ana.id, group, bea.id);
    expect(first.ok).toBe(true);
    const again = await inviteFriend(ana.client, ana.id, group, bea.id);
    expect(again).toMatchObject({ ok: false, code: "conflict", message: GROUP_ERRORS.invitationPending });
    expect(await invitations(bea.id)).toEqual([expect.objectContaining({ status: "pending" })]);
  });

  it("sigue siendo miembro: «ya es miembro» (409), no 500, y su invitación aceptada se queda", async () => {
    const [inv] = await invitations(bea.id);
    await accept(bea, inv.id);
    expect(await isMember(group, bea.id)).toBe(true);
    as(ana);
    const res = await inviteFriend(ana.client, ana.id, group, bea.id);
    expect(res).toMatchObject({ ok: false, code: "conflict", message: GROUP_ERRORS.alreadyMember });
    expect(await invitations(bea.id)).toEqual([expect.objectContaining({ status: "accepted" })]);
  });

  it("salió del grupo: se le puede volver a invitar y aceptar", async () => {
    const { error } = await bea.client.from("group_members").delete().eq("group_id", group).eq("user_id", bea.id);
    expect(error).toBeNull();
    expect(await isMember(group, bea.id)).toBe(false);

    as(ana);
    const res = await inviteFriend(ana.client, ana.id, group, bea.id);
    expect(res.ok).toBe(true);
    const rows = await invitations(bea.id);
    expect(rows).toEqual([expect.objectContaining({ status: "pending" })]);

    await accept(bea, rows[0].id);
    expect(await isMember(group, bea.id)).toBe(true);
  });

  it("expulsado: el dueño puede volver a invitarle", async () => {
    as(ana);
    expect((await inviteFriend(ana.client, ana.id, group, cris.id)).ok).toBe(true);
    await accept(cris, (await invitations(cris.id))[0].id);
    expect(await isMember(group, cris.id)).toBe(true);

    as(ana);
    expect((await removeMember(ana.client, ana.id, group, cris.id)).ok).toBe(true);
    expect(await isMember(group, cris.id)).toBe(false);

    as(ana);
    const res = await inviteFriend(ana.client, ana.id, group, cris.id);
    expect(res.ok).toBe(true);
    expect(await invitations(cris.id)).toEqual([expect.objectContaining({ status: "pending" })]);
  });
});
