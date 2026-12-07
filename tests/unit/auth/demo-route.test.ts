/**
 * POST /api/auth/demo (E-DEMO, En0c): solo desde la propia web; sin
 * DEMO_USER_EMAIL o por encima del límite, vuelve al login con el aviso; la
 * sesión solo vale si la cuenta es demo.
 */
// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from "vitest";

const env = vi.hoisted(() => ({ DEMO_USER_EMAIL: "demo@k.test" as string | undefined }));
const rate = vi.hoisted(() => ({ allowed: true }));
const mockGenerateLink = vi.fn();
const mockVerifyOtp = vi.fn();
const mockSignOut = vi.fn();

vi.mock("@/lib/env.server", () => ({ env }));
vi.mock("@/lib/rate-limit", () => ({
  LIMITS: { demo_login: { windowMs: 60_000, max: 10 } },
  checkRateLimitDistributed: async () => ({ allowed: rate.allowed }),
}));
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({ auth: { admin: { generateLink: mockGenerateLink } } }),
}));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({ auth: { verifyOtp: mockVerifyOtp, signOut: mockSignOut } }),
}));

import { POST } from "@/app/api/auth/demo/route";

function call(headers: Record<string, string>, locale = "en") {
  const body = new FormData();
  body.set("locale", locale);
  return POST(new Request("https://k.test/api/auth/demo", { method: "POST", headers, body }));
}

const SAME = { "sec-fetch-site": "same-origin" };

describe("POST /api/auth/demo", () => {
  beforeEach(() => {
    env.DEMO_USER_EMAIL = "demo@k.test";
    rate.allowed = true;
    mockGenerateLink.mockReset().mockResolvedValue({ data: { properties: { hashed_token: "h" } }, error: null });
    mockVerifyOtp.mockReset().mockResolvedValue({ data: { user: { app_metadata: { demo: true } } }, error: null });
    mockSignOut.mockReset().mockResolvedValue({ error: null });
  });

  it("desde otra web (Sec-Fetch-Site cross-site) → 403 y no toca la sesión", async () => {
    const res = await call({ "sec-fetch-site": "cross-site" });
    expect(res.status).toBe(403);
    expect(mockGenerateLink).not.toHaveBeenCalled();
    expect(mockVerifyOtp).not.toHaveBeenCalled();
  });

  it("sin Sec-Fetch-Site y con Origin ajeno → 403", async () => {
    const res = await call({ origin: "https://otra.test" });
    expect(res.status).toBe(403);
    expect(mockGenerateLink).not.toHaveBeenCalled();
  });

  it("sin Sec-Fetch-Site ni Origin → 403", async () => {
    const res = await call({});
    expect(res.status).toBe(403);
  });

  it("desde la propia web (Origin) entra en la demo", async () => {
    const res = await call({ origin: "https://k.test" });
    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toBe("https://k.test/en/home");
  });

  it("desde la propia web (Sec-Fetch-Site) entra en la demo", async () => {
    const res = await call(SAME, "es");
    expect(res.headers.get("location")).toBe("https://k.test/es/home");
    expect(mockVerifyOtp).toHaveBeenCalledWith({ type: "email", token_hash: "h" });
  });

  it("sin DEMO_USER_EMAIL → login con demo_unavailable", async () => {
    env.DEMO_USER_EMAIL = undefined;
    const res = await call(SAME);
    expect(res.headers.get("location")).toBe("https://k.test/en/login?error=demo_unavailable");
    expect(mockGenerateLink).not.toHaveBeenCalled();
  });

  it("por encima del límite → login con demo_unavailable", async () => {
    rate.allowed = false;
    const res = await call(SAME);
    expect(res.headers.get("location")).toBe("https://k.test/en/login?error=demo_unavailable");
    expect(mockGenerateLink).not.toHaveBeenCalled();
  });

  it("si la cuenta no es demo, cierra la sesión y vuelve al login", async () => {
    mockVerifyOtp.mockResolvedValue({ data: { user: { app_metadata: {} } }, error: null });
    const res = await call(SAME);
    expect(mockSignOut).toHaveBeenCalled();
    expect(res.headers.get("location")).toBe("https://k.test/en/login?error=demo_unavailable");
  });
});
