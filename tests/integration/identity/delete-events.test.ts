// ============================================================
// KULTURA — Al borrar una cuenta, su rastro sale de los eventos ajenos
// (contra kultura-test)
// ============================================================

import { afterAll, describe, expect, it } from "vitest";
import { deleteAccountNow } from "@/lib/account/account-state";
import { adminClient, configured, createUser, deleteCreatedUsers } from "../rls/helpers";

describe.skipIf(!configured)("borrado de cuenta: eventos de otras personas", () => {
  afterAll(deleteCreatedUsers, 60_000);

  it("quita quién invitó y conserva el resto del evento", async () => {
    const admin = adminClient();
    const host = await createUser("dev-host");
    const guest = await createUser("dev-guest");
    const { data: me } = await admin.from("users").select("username").eq("id", host.id).single();
    const insert = await admin.from("analytics_events").insert([
      { user_id: guest.id, name: "signup_completed", props: { ref: me!.username, channel: "ref" } },
      { user_id: guest.id, name: "invite_accepted", props: { inviter_id: host.id } },
      { user_id: guest.id, name: "first_title", props: { ref: "otra-persona" } },
    ]);
    expect(insert.error).toBeNull();

    expect((await deleteAccountNow(admin as never, host.id)).ok).toBe(true);

    const { data } = await admin.from("analytics_events").select("name, props").eq("user_id", guest.id);
    const props = Object.fromEntries((data ?? []).map((e) => [e.name, e.props]));
    expect(props).toMatchObject({
      signup_completed: { channel: "ref" },
      invite_accepted: {},
      first_title: { ref: "otra-persona" },
    });
    expect(JSON.stringify(data)).not.toContain(host.id);
    expect(JSON.stringify(data)).not.toContain(me!.username);
  }, 60_000);
});
