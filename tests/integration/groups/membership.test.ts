// ============================================================
// KULTURA — Unirse y salir explícitos (fase 8.5 G0c), contra kultura-test
//
// `POST /join` alternaba: con la página desfasada, «Unirse» sacaba del grupo y
// «Salir» metía. Aquí corre el servicio de verdad (`setMembership`) con la
// sesión de quien actúa y la RLS del proyecto de test: con `action` repetir
// no deshace nada; sin ella sigue alternando (clientes viejos); el dueño no
// sale; un privado no deja entrar sin invitación.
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
  type TestUser,
} from "../rls/helpers";

const session: { client: SupabaseClient | null } = { client: null };
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => session.client }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => adminClient() }));

import { setMembership } from "@/lib/groups/service";
import { GROUP_ERRORS } from "@/lib/groups/errors";

describe.skipIf(!configured)("grupos: unirse y salir explícitos (proyecto de test)", () => {
  let ana: TestUser; // dueña
  let bea: TestUser;
  let open: string;
  let closed: string;

  const as = (u: TestUser) => {
    session.client = u.client;
    return u;
  };

  beforeAll(async () => {
    ana = await createUser("g0c-ana");
    bea = await createUser("g0c-bea");
    open = await createGroup(ana, true);
    closed = await createGroup(ana, false);
  });

  afterAll(async () => {
    await deleteCreatedUsers();
  });

  it("unirse dos veces: entra una vez y la segunda no la saca", async () => {
    as(bea);
    expect(await setMembership(bea.client, bea.id, open, "join")).toEqual({
      ok: true,
      value: { joined: true, changed: true },
    });
    expect(await setMembership(bea.client, bea.id, open, "join")).toEqual({
      ok: true,
      value: { joined: true, changed: false },
    });
    expect(await isMember(open, bea.id)).toBe(true);
  });

  it("salir dos veces: sale una vez y la segunda no la mete", async () => {
    as(bea);
    expect(await setMembership(bea.client, bea.id, open, "leave")).toEqual({
      ok: true,
      value: { joined: false, changed: true },
    });
    expect(await setMembership(bea.client, bea.id, open, "leave")).toEqual({
      ok: true,
      value: { joined: false, changed: false },
    });
    expect(await isMember(open, bea.id)).toBe(false);
  });

  it("sin acción alterna, como antes", async () => {
    as(bea);
    expect(await setMembership(bea.client, bea.id, open)).toMatchObject({ ok: true, value: { joined: true } });
    expect(await setMembership(bea.client, bea.id, open)).toMatchObject({ ok: true, value: { joined: false } });
    expect(await isMember(open, bea.id)).toBe(false);
  });

  it("la dueña no puede salir; «unirse» siendo dueña no cambia nada", async () => {
    as(ana);
    expect(await setMembership(ana.client, ana.id, open, "leave")).toMatchObject({
      ok: false,
      code: "forbidden",
      message: GROUP_ERRORS.ownerCannotLeave,
    });
    expect(await setMembership(ana.client, ana.id, open, "join")).toEqual({
      ok: true,
      value: { joined: true, changed: false },
    });
    expect(await isMember(open, ana.id)).toBe(true);
  });

  it("un privado sin invitación no se ve: 404, y no entra", async () => {
    as(bea);
    expect(await setMembership(bea.client, bea.id, closed, "join")).toMatchObject({ ok: false, code: "not_found" });
    expect(await isMember(closed, bea.id)).toBe(false);
  });
});
