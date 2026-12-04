/**
 * Fase 8.5 Av0f · plazos de conservación del cron diario contra el proyecto
 * Supabase de TEST (se salta sin SUPABASE_TEST_*). Comprueba con el service
 * role de verdad (permisos, filtros de PostgREST y `count`) que se borra lo
 * viejo y se queda lo reciente. OJO: `purgeRetention` borra en TODA la base de
 * test lo que cumple el plazo; las comprobaciones miran solo su usuario.
 * Ningún otro test de integración crea filas viejas de estas tablas.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { adminClient, configured, createUser, deleteCreatedUsers, type TestUser } from "../rls/helpers";
import { purgeRetention, emailSendsCutoffWeek } from "@/app/api/cron/daily/retention";

const DAY = 86_400_000;
const ago = (days: number) => new Date(Date.now() - days * DAY).toISOString();

describe.skipIf(!configured)("Av0f retención (proyecto de test)", () => {
  let user: TestUser;

  beforeAll(async () => {
    user = await createUser("av0f-retencion");
  });
  afterAll(async () => {
    await deleteCreatedUsers();
  });

  it("borra envíos de hace más de 13 semanas, enlaces de más de 2 días y avisos viejos; deja lo reciente", async () => {
    const admin = adminClient();
    const recentWeek = emailSendsCutoffWeek(new Date());
    expect((await admin.from("email_sends").insert([
      { user_id: user.id, period: "2020-W01", status: "sent" },
      { user_id: user.id, period: recentWeek, status: "sent" },
    ])).error).toBeNull();
    expect((await admin.from("email_optin_requests").insert([
      { user_id: user.id, created_at: ago(10) },
      { user_id: user.id, created_at: ago(0) },
    ])).error).toBeNull();
    const n = (label: string, created: number, read: number | null) => ({
      user_id: user.id,
      type: "recommendation",
      payload: { label },
      created_at: ago(created),
      read_at: read === null ? null : ago(read),
    });
    expect((await admin.from("notifications").insert([
      n("leida-vieja", 120, 100),
      n("sin-leer-de-hace-un-ano", 400, null),
      n("sin-leer-de-hace-100-dias", 100, null),
      n("leida-reciente", 10, 5),
    ])).error).toBeNull();

    const r = await purgeRetention(admin);
    expect(r.status).toBe("done");
    // `count: 'exact'` llega de PostgREST: al menos las filas de este usuario.
    expect(r.emailSends).toMatchObject({ status: "done" });
    expect((r.emailSends as { deleted: number }).deleted).toBeGreaterThanOrEqual(1);
    expect((r.optinRequests as { deleted: number }).deleted).toBeGreaterThanOrEqual(1);
    expect((r.readNotifications as { deleted: number }).deleted).toBeGreaterThanOrEqual(1);
    expect((r.oldNotifications as { deleted: number }).deleted).toBeGreaterThanOrEqual(1);

    const sends = await admin.from("email_sends").select("period").eq("user_id", user.id);
    expect(sends.data?.map((x) => x.period)).toEqual([recentWeek]);
    const optins = await admin.from("email_optin_requests").select("id").eq("user_id", user.id);
    expect(optins.data).toHaveLength(1);
    const notes = await admin.from("notifications").select("payload").eq("user_id", user.id);
    expect(notes.data?.map((x) => (x.payload as { label: string }).label).sort()).toEqual([
      "leida-reciente",
      "sin-leer-de-hace-100-dias",
    ]);
  });
});
