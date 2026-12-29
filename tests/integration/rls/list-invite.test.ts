/**
 * Invitar dos veces a la misma persona a una lista: entra una vez y recibe un
 * solo aviso. Uso: npm run test:integration -- tests/integration/rls/list-invite
 */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { inviteMember } from "@/lib/lists/service";
import { adminClient, configured, createUser, deleteCreatedUsers, makeFriends, type TestUser } from "./helpers";

vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => adminClient() }));

describe.skipIf(!configured)("invitar a una lista", () => {
  let owner: TestUser;
  let friend: TestUser;
  let listId: string;

  beforeAll(async () => {
    owner = await createUser("duena");
    friend = await createUser("invitada");
    await makeFriends(owner, friend);
    listId = crypto.randomUUID();
    const { error } = await owner.client
      .from("lists")
      .insert({ id: listId, owner_id: owner.id, name: "Compartida", media_type: "movie", is_collaborative: true });
    expect(error).toBeNull();
  }, 60_000);

  afterAll(deleteCreatedUsers, 60_000);

  it("la segunda invitación no repite el aviso", async () => {
    expect((await inviteMember(owner.client, owner.id, listId, friend.id)).ok).toBe(true);
    expect((await inviteMember(owner.client, owner.id, listId, friend.id)).ok).toBe(true);
    const { count } = await adminClient()
      .from("notifications")
      .select("id", { count: "exact", head: true })
      .eq("user_id", friend.id)
      .eq("type", "list_invite");
    expect(count).toBe(1);
  });
});
