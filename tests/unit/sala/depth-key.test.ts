// ============================================================
// Fase 8.5 · 3D-3a: la clave de los mapas de la sala (`depth-key.ts`). Los
// casos están en un JSON que comparte con la prueba de la tarea de los mapas (3D-2).
// ============================================================

import { describe, expect, it } from "vitest";
import cases from "./depth-key-cases.json";
import { depthKeyProvider, depthSourceKey } from "@/lib/sala/depth-key";

describe("depthSourceKey (casos compartidos)", () => {
  for (const { src, key } of cases.casos) {
    it(`${src || "(vacía)"} → ${key ?? "sin mapas"}`, () => {
      expect(depthSourceKey(src)).toBe(key);
    });
  }

  it("sin URL: sin mapas", () => {
    expect(depthSourceKey(null)).toBeNull();
    expect(depthSourceKey(undefined)).toBeNull();
  });

  it("la misma imagen a cualquier tamaño da la misma clave", () => {
    const sizes = ["w300", "w780", "w1280", "original"].map((s) => depthSourceKey(`https://image.tmdb.org/t/p/${s}/abc.jpg`));
    expect(new Set(sizes)).toEqual(new Set(["tmdb/abc.jpg"]));
  });
});

describe("depthKeyProvider", () => {
  it("lee el proveedor de la clave", () => {
    expect(depthKeyProvider("tmdb/abc.jpg")).toBe("tmdb");
    expect(depthKeyProvider("rawg/games/a/b.jpg")).toBe("rawg");
    expect(depthKeyProvider("anilist/x.jpg")).toBeNull();
    expect(depthKeyProvider("")).toBeNull();
  });
});
