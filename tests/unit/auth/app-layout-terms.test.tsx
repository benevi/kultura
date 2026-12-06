/**
 * En0a (fase 8.5): `(app)/layout.tsx` no deja usar la app sin la aceptación de
 * edad y términos guardada en `account_state`. Va a /welcome (que solo pide la
 * casilla si ya hizo el onboarding) con la página de origen como `next`.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";

const h = vi.hoisted(() => ({
  user: { id: "u1", created_at: "2026-01-01T00:00:00Z", app_metadata: {}, user_metadata: {} } as Record<string, unknown>,
  state: { data: null as unknown, error: null as unknown },
  headers: new Map<string, string>(),
  queried: [] as string[],
}));

vi.mock("@/components/layout/AppChrome", () => ({
  getChromeSession: async () => ({ user: h.user, profile: { id: "u1", username: "antigua" } }),
  AppChrome: ({ children }: { children: unknown }) => children,
}));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    from: (table: string) => {
      h.queried.push(table);
      const c: Record<string, unknown> = {};
      c.select = () => c;
      c.eq = () => c;
      c.maybeSingle = async () => h.state;
      return c;
    },
  }),
}));
vi.mock("next/headers", () => ({ headers: async () => ({ get: (k: string) => h.headers.get(k) ?? null }) }));
class RedirectSignal extends Error {
  constructor(public url: string) {
    super(`NEXT_REDIRECT ${url}`);
  }
}
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new RedirectSignal(url);
  },
}));
vi.mock("@/lib/social/notifications", () => ({ getUnreadCount: async () => 0 }));
vi.mock("next-intl/server", () => ({ getTranslations: async () => (k: string) => k }));
vi.mock("@/components/pwa/PwaShell", () => ({ PwaShell: () => null }));
vi.mock("@/lib/flags/sala", () => ({ salaMarcaEnabled: async () => false }));

import AppLayout from "@/app/[locale]/(app)/layout";

async function run(locale = "es"): Promise<string | null> {
  try {
    await AppLayout({ children: null, params: Promise.resolve({ locale }) });
    return null;
  } catch (e) {
    if (e instanceof RedirectSignal) return e.url;
    throw e;
  }
}

describe("(app)/layout · términos obligatorios (En0a)", () => {
  beforeEach(() => {
    h.user = { id: "u1", created_at: "2026-01-01T00:00:00Z", app_metadata: {}, user_metadata: {} };
    h.state = { data: null, error: null };
    h.headers.clear();
    h.queried = [];
  });

  it("con la aceptación en account_state, entra", async () => {
    h.state = { data: { terms_accepted_at: "2026-10-22T10:00:00Z" }, error: null };
    expect(await run()).toBeNull();
    expect(h.queried).toEqual(["account_state"]);
  });

  it("sin fila de account_state (cuenta anterior a la casilla) → /welcome con su destino", async () => {
    h.headers.set("x-pathname", "/es/library?status=watching");
    expect(await run()).toBe(`/es/welcome?next=${encodeURIComponent("/es/library?status=watching")}`);
  });

  it("con la fila pero sin aceptación → /welcome (sin x-pathname, al inicio)", async () => {
    h.state = { data: { terms_accepted_at: null }, error: null };
    expect(await run("en")).toBe(`/en/welcome?next=${encodeURIComponent("/en/home")}`);
  });

  it("los metadatos no cuentan: ni user_metadata.terms_accepted ni app_metadata", async () => {
    h.user = { ...h.user, user_metadata: { terms_accepted: true }, app_metadata: { terms_accepted_at: "2026-09-01T00:00:00Z" } };
    expect(await run()).toMatch(/^\/es\/welcome\?next=/);
  });

  it("una x-pathname peligrosa no viaja como next", async () => {
    h.headers.set("x-pathname", "//evil.com");
    expect(await run()).toBe(`/es/welcome?next=${encodeURIComponent("/es/home")}`);
  });

  it("si la lectura falla, deja entrar (se vuelve a mirar en la siguiente página)", async () => {
    h.state = { data: null, error: { message: "caída" } };
    expect(await run()).toBeNull();
  });

  it("la demo no necesita aceptar y no se consulta", async () => {
    h.user = { ...h.user, app_metadata: { demo: true } };
    expect(await run()).toBeNull();
    expect(h.queried).toEqual([]);
  });
});
