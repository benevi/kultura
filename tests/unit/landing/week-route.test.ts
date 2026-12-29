// @vitest-environment node
// Imágenes semanales de la portada por nuestro dominio: solo los nombres que
// escribe la tarea semanal, y caché larga solo si la imagen existe.
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

vi.mock("@/lib/env.public", () => ({ publicEnv: { NEXT_PUBLIC_SUPABASE_URL: "https://abc.supabase.co/" } }));

import { GET } from "@/app/landing/week/[date]/[file]/route";

const fetchMock = vi.fn();
const get = (date: string, file: string) =>
  GET(new Request("https://x.app/"), { params: Promise.resolve({ date, file }) });

beforeEach(() => vi.stubGlobal("fetch", fetchMock.mockReset()));
afterEach(() => vi.unstubAllGlobals());

describe("GET /landing/week/[date]/[file]", () => {
  it("devuelve la imagen del bucket con caché de un año", async () => {
    fetchMock.mockResolvedValue(new Response("jpg", { headers: { "content-type": "image/jpeg", "set-cookie": "a=b" } }));
    const res = await get("2026-11-09", "hero-0_d.jpg");
    expect(fetchMock.mock.calls[0][0]).toBe(
      "https://abc.supabase.co/storage/v1/object/public/landing/2026-11-09/hero-0_d.jpg",
    );
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toContain("s-maxage=31536000");
    // Con una cookie, el CDN no la guardaría.
    expect(res.headers.get("set-cookie")).toBeNull();
  });

  it.each([
    ["..", "hero-0.jpg"],
    ["2026-11-09", "../../otro/a.jpg"],
    ["2026-11-09", "a%2fb.jpg"],
    ["2026-11-09", "hero-0.svg"],
    ["2026-11-9", "hero-0.jpg"],
  ])("rechaza %s/%s sin pedir nada", async (date, file) => {
    expect((await get(date, file)).status).toBe(404);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("si no está o no es una imagen, 404 con caché corta; si falla la red, 502 sin caché", async () => {
    fetchMock.mockResolvedValueOnce(new Response("{}", { status: 400, headers: { "content-type": "application/json" } }));
    const missing = await get("2026-11-09", "hero-9.jpg");
    expect(missing.status).toBe(404);
    expect(missing.headers.get("cache-control")).not.toContain("31536000");
    fetchMock.mockRejectedValueOnce(new Error("red"));
    const down = await get("2026-11-09", "hero-0.jpg");
    expect(down.status).toBe(502);
    expect(down.headers.get("cache-control")).toBe("no-store");
  });
});
