import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/best/best-of", () => ({
  BEST_FORMATS: ["movie"],
  bestYears: () => [2026],
  getBestRanking: vi.fn(),
  getFeaturedRanking: vi.fn(async () => ({ year: 2026, ranking: { items: [] } })),
}));
vi.mock("@/lib/landing/showcase", () => ({ getLandingShowcase: vi.fn(async () => []) }));

describe("GET /api/landing/sources", () => {
  it("responde y, pasado el cupo de la IP, 429", async () => {
    const { GET } = await import("@/app/api/landing/sources/route");
    const call = (ip: string) =>
      GET(new Request("http://localhost/api/landing/sources", { headers: { "x-forwarded-for": ip } }));
    for (let i = 0; i < 10; i++) expect((await call("192.0.2.1")).status).toBe(200);
    expect((await call("192.0.2.1")).status).toBe(429);
    expect((await call("192.0.2.2")).status).toBe(200);
  });
});
