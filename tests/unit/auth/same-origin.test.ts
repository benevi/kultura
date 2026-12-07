/**
 * `isSameOriginRequest` (En0c): Sec-Fetch-Site manda; si no viene, Origin; el
 * Referer solo si se pide (navegaciones GET).
 */
import { describe, it, expect } from "vitest";
import { isSameOriginRequest } from "@/lib/utils/same-origin";

const URL_ = "https://k.test/api/auth/demo";
const req = (headers: Record<string, string>) => new Request(URL_, { method: "POST", headers });

describe("isSameOriginRequest", () => {
  it("Sec-Fetch-Site decide si viene", () => {
    expect(isSameOriginRequest(req({ "sec-fetch-site": "same-origin" }))).toBe(true);
    expect(isSameOriginRequest(req({ "sec-fetch-site": "cross-site", origin: "https://k.test" }))).toBe(false);
    expect(isSameOriginRequest(req({ "sec-fetch-site": "same-site" }))).toBe(false);
    expect(isSameOriginRequest(req({ "sec-fetch-site": "none" }))).toBe(false);
  });

  it("sin Sec-Fetch-Site, Origin tiene que ser el mismo", () => {
    expect(isSameOriginRequest(req({ origin: "https://k.test" }))).toBe(true);
    expect(isSameOriginRequest(req({ origin: "https://otra.test" }))).toBe(false);
    expect(isSameOriginRequest(req({ origin: "null" }))).toBe(false);
  });

  it("sin cabeceras, no", () => {
    expect(isSameOriginRequest(req({}))).toBe(false);
  });

  it("el Referer solo cuenta con allowReferer", () => {
    const r = req({ referer: "https://k.test/es" });
    expect(isSameOriginRequest(r)).toBe(false);
    expect(isSameOriginRequest(r, "https://k.test", { allowReferer: true })).toBe(true);
    expect(isSameOriginRequest(req({ referer: "https://otra.test/" }), "https://k.test", { allowReferer: true })).toBe(false);
    expect(isSameOriginRequest(req({ referer: "no es una url" }), "https://k.test", { allowReferer: true })).toBe(false);
  });
});
