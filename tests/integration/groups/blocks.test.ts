// ============================================================
// KULTURA — Bloqueos dentro de un grupo (fase 8.5 G0d), contra kultura-test
//
// Con un bloqueo en cualquier sentido no se ven las publicaciones ni el
// nombre de esa persona en el grupo; el dueño sigue viendo a todos en
// «Miembros». Aquí corren las lecturas de verdad (`getGroupMembers`,
// `getGroupPosts`, `getVisiblePost`, `getNotifications`) con la sesión de
// quien mira y `has_block_with` del proyecto de test.
// ============================================================

import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  adminClient,
  configured,
  createGroup,
  createUser,
  deleteCreatedUsers,
  makeFriends,
  type TestUser,
} from "../rls/helpers";

const session: { client: SupabaseClient | null } = { client: null };
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => session.client }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => adminClient() }));
vi.mock("server-only", () => ({}));

import { getGroupMembers, getGroupPosts } from "@/lib/social/groups";
import { groupViewFor } from "@/lib/groups/blocks";
import { getVisiblePost, inviteFriend } from "@/lib/groups/service";
import { getNotifications } from "@/lib/social/notifications";

describe.skipIf(!configured)("grupos: bloqueos (proyecto de test)", () => {
  let ana: TestUser; // dueña
  let bea: TestUser;
  let cris: TestUser; // bea la bloquea
  let dani: TestUser; // bloquea a la dueña
  let group: string;
  const postIds: Record<string, string> = {};

  const as = (u: TestUser) => {
    session.client = u.client;
    return u;
  };

  async function block(blocker: TestUser, blocked: TestUser) {
    const { error } = await blocker.client.from("blocks").insert({ blocker_id: blocker.id, blocked_id: blocked.id });
    if (error) throw new Error(`block: ${error.message}`);
  }

  async function post(author: TestUser, content: string) {
    const { data, error } = await adminClient()
      .from("group_posts")
      .insert({ group_id: group, user_id: author.id, content })
      .select("id")
      .single();
    if (error) throw new Error(`post: ${error.message}`);
    postIds[author.id] = (data as { id: string }).id;
  }

  async function viewAs(u: TestUser) {
    as(u);
    const [members, posts] = await Promise.all([getGroupMembers(group, 20), getGroupPosts(group)]);
    return groupViewFor(u.client, u.id, { members, posts, isOwner: u.id === ana.id });
  }

  beforeAll(async () => {
    ana = await createUser("g0d-ana");
    bea = await createUser("g0d-bea");
    cris = await createUser("g0d-cris");
    dani = await createUser("g0d-dani");
    group = await createGroup(ana, true);
    for (const u of [bea, cris, dani]) {
      const { error } = await u.client.from("group_members").insert({ group_id: group, user_id: u.id, role: "member" });
      if (error) throw new Error(`join: ${error.message}`);
    }
    for (const u of [ana, bea, cris, dani]) await post(u, `hola de ${u.id}`);
    await block(bea, cris);
    await block(dani, ana);
  });

  afterAll(async () => {
    await deleteCreatedUsers();
  });

  it("quien bloquea no ve a la bloqueada: ni en «Miembros» ni en el muro", async () => {
    const view = await viewAs(bea);
    expect(view.listedMembers.map((m) => m.userId)).not.toContain(cris.id);
    expect(view.posts.map((p) => p.user_id)).not.toContain(cris.id);
    expect(view.posts.map((p) => p.user_id).sort()).toEqual([ana.id, bea.id, dani.id].sort());
    expect(view.memberCount).toBe(4);
  });

  it("la bloqueada tampoco ve a quien la bloqueó (el otro sentido)", async () => {
    const view = await viewAs(cris);
    expect(view.listedMembers.map((m) => m.userId)).not.toContain(bea.id);
    expect(view.posts.map((p) => p.user_id)).not.toContain(bea.id);
  });

  it("la dueña ve a todos en «Miembros», pero no las publicaciones de quien la bloqueó", async () => {
    const view = await viewAs(ana);
    expect(view.listedMembers.map((m) => m.userId).sort()).toEqual([ana.id, bea.id, cris.id, dani.id].sort());
    expect(view.previewMembers.map((m) => m.userId)).not.toContain(dani.id);
    expect(view.posts.map((p) => p.user_id)).not.toContain(dani.id);
  });

  it("tiempo real: la publicación de alguien con bloqueo da 404; la de otra persona, sí", async () => {
    as(bea);
    expect(await getVisiblePost(bea.client, bea.id, group, postIds[cris.id])).toMatchObject({
      ok: false,
      code: "not_found",
    });
    const ok = await getVisiblePost(bea.client, bea.id, group, postIds[ana.id]);
    expect(ok.ok && ok.value.user_id).toBe(ana.id);
  });

  it("un aviso de invitación de alguien con quien luego hay bloqueo deja de salir", async () => {
    const eva = await createUser("g0d-eva");
    const priv = await createGroup(ana, false);
    await makeFriends(ana, eva);
    as(ana);
    expect((await inviteFriend(ana.client, ana.id, priv, eva.id)).ok).toBe(true);

    as(eva);
    const before = await getNotifications(eva.id);
    expect(before.filter((n) => n.type === "group_invite" && n.payload.groupId === priv)).toHaveLength(1);

    await block(eva, ana);
    as(eva);
    const after = await getNotifications(eva.id);
    expect(after.filter((n) => n.type === "group_invite")).toHaveLength(0);
  });
});
