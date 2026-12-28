// @vitest-environment jsdom
// ============================================================
// Fase 8.5 · 3D-4: cuando el 3D de la ficha no llega a montarse, el porqué
// queda en la sala (`data-sala3d-why`) y se enseña solo con `?3d=motivo`.
// ============================================================

import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type Opts = { onState: (on: boolean, why?: string) => void };
const mount = vi.hoisted(() => ({ run: async (_o: Opts): Promise<null> => null }));
vi.mock("@/components/media/sala/three-d/engine", () => ({ mountSala3D: (o: Opts) => mount.run(o) }));
vi.mock("@/components/media/sala/three-d/waits", () => ({
  whenLoaded: async () => true,
  whenIdle: async () => true,
  whenVisible: async () => true,
  whenImage: async () => true,
}));

import { SalaFicha3DGate } from "@/components/media/sala/three-d/SalaFicha3DGate";

const depth = { sourceKey: "tmdb/abc.jpg", mask: "https://abc.supabase.co/m.png", depth: "https://abc.supabase.co/d.jpg", width: 1280, height: 720 };
let reduce = false;

function show(query: string) {
  window.history.replaceState(null, "", `/es/media/movie/1${query}`);
  document.body.innerHTML = `
    <div data-sala-stage="image">
      <div class="sala-stage-image"><img alt="" src="https://image.tmdb.org/t/p/w1280/abc.jpg"></div>
      <div class="sala-stage-veil"></div>
      <h1 class="sala-stage-heading"><span data-sala-title-text="">Coco</span></h1>
      <div id="isla"></div>
    </div>`;
  render(<SalaFicha3DGate depth={depth} motionLabel="Movimiento" />, { container: document.getElementById("isla")! });
  return document.querySelector<HTMLElement>("[data-sala-stage]")!;
}

beforeEach(() => {
  reduce = false;
  vi.stubGlobal("matchMedia", (q: string) => ({ matches: reduce && q.includes("reduced-motion"), media: q, addEventListener() {}, removeEventListener() {} }));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  document.body.innerHTML = "";
  window.history.replaceState(null, "", "/");
});

describe("por qué no hay 3D", () => {
  it("el motor no se monta: queda dicho, y sin `?3d=motivo` no se enseña", async () => {
    mount.run = async (o) => {
      o.onState(false, "sin webgl");
      return null;
    };
    const stage = show("");
    await waitFor(() => expect(stage.dataset.sala3dWhy).toBe("sin webgl"));
    expect(screen.queryByText(/3D:/)).toBeNull();
    expect(stage.querySelector("canvas")).toBeNull();
  });

  it("con `?3d=motivo` se enseña en la pantalla", async () => {
    mount.run = async (o) => {
      o.onState(false, "medida");
      return null;
    };
    show("?3d=motivo");
    expect(await screen.findByText("3D: medida")).toBeTruthy();
  });

  it("movimiento reducido: dice cuál lo apaga", async () => {
    reduce = true;
    show("?3d=motivo");
    expect(await screen.findByText("3D: (prefers-reduced-motion: reduce)")).toBeTruthy();
  });

  it("un error del motor no se calla ni deja el lienzo puesto", async () => {
    mount.run = async () => {
      throw new Error("roto");
    };
    const stage = show("?3d=motivo");
    expect(await screen.findByText("3D: error: roto")).toBeTruthy();
    expect(stage.querySelector("canvas")).toBeNull();
  });
});
