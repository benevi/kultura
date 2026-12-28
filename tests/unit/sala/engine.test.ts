// @vitest-environment jsdom
// ============================================================
// Fase 8.5 · 3D-3a: el motor 3D de la sala sin WebGL (jsdom no tiene
// contexto) no rompe y deja la sala 2D tal cual; cuándo no se monta; de dónde
// sale la imagen para la GPU; qué letras admiten la figura por delante; y que
// la sala solo lleva la isla con mapas de SU imagen.
// ============================================================

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { coverFit, mountSala3D, pickLetters, titleColor } from "@/components/media/sala/three-d/engine";
import { sala3dBlocked, appReducedMotion } from "@/components/media/sala/three-d/conditions";
import { imageIsTextureSafe } from "@/components/media/sala/three-d/texture-url";
import { requiredFamilies, stretchPercent } from "@/components/media/sala/three-d/title-mask";
import { salaFicha3DFor } from "@/components/media/sala/SalaFichaHero";
import { isSoftwareRenderer, loadCorsImage, pendingCorsImages } from "@/lib/gl";
import { whenIdle, whenImage, whenLoaded } from "@/components/media/sala/three-d/waits";

let matches: (q: string) => boolean = () => false;

beforeEach(() => {
  matches = () => false;
  vi.stubGlobal("matchMedia", (q: string) => ({ matches: matches(q), media: q, addEventListener() {}, removeEventListener() {} }));
  vi.stubGlobal("IntersectionObserver", class { observe() {} unobserve() {} disconnect() {} });
  HTMLCanvasElement.prototype.getContext = (() => null) as unknown as HTMLCanvasElement["getContext"];
});
afterEach(() => vi.unstubAllGlobals());

function stage() {
  document.body.innerHTML = `
    <div data-sala-stage="image" class="sala-stage">
      <div class="sala-stage-image"><img alt="" src="https://image.tmdb.org/t/p/w1280/abc.jpg" crossorigin="anonymous"></div>
      <div aria-hidden="true" class="sala-stage-veil"></div>
      <h1 class="sala-stage-heading"><span data-sala-title-text="" class="sala-title-text">Parásitos</span></h1>
    </div>`;
  const s = document.querySelector<HTMLElement>("[data-sala-stage]")!;
  const img = s.querySelector("img")!;
  Object.defineProperty(img, "complete", { value: true });
  Object.defineProperty(img, "naturalWidth", { value: 1280 });
  Object.defineProperty(img, "naturalHeight", { value: 720 });
  return { s, img };
}

describe("motor sin WebGL", () => {
  it("devuelve null, dice por qué y no toca la sala 2D", async () => {
    const { s, img } = stage();
    const before = s.outerHTML;
    const canvas = document.createElement("canvas");
    const onState = vi.fn();
    const handle = await mountSala3D({
      stage: s,
      img,
      text: s.querySelector<HTMLElement>("[data-sala-title-text]")!,
      veil: s.querySelector<HTMLElement>(".sala-stage-veil")!,
      canvas,
      maps: { mask: "https://abc.supabase.co/m.png", depth: "https://abc.supabase.co/d.jpg" },
      onState,
    });
    expect(handle).toBeNull();
    expect(onState).toHaveBeenCalledWith(false, "sin webgl");
    expect(s.outerHTML).toBe(before);
  });

  it("con la imagen sin cargar ni lo intenta", async () => {
    const { s } = stage();
    const img = document.createElement("img");
    const onState = vi.fn();
    const handle = await mountSala3D({
      stage: s, img, text: s, veil: s, canvas: document.createElement("canvas"),
      maps: { mask: "m", depth: "d" }, onState,
    });
    expect(handle).toBeNull();
    expect(onState).toHaveBeenCalledWith(false, "imagen");
  });
});

describe("cuándo no se monta", () => {
  it("movimiento reducido, contraste alto, colores forzados y ahorro de datos", () => {
    const { s } = stage();
    expect(sala3dBlocked(s)).toBeNull();
    for (const q of ["(prefers-reduced-motion: reduce)", "(prefers-contrast: more)", "(forced-colors: active)"]) {
      matches = (x) => x === q;
      expect(sala3dBlocked(s)).toBe(q);
    }
    matches = () => false;
    vi.stubGlobal("navigator", { connection: { saveData: true } });
    expect(sala3dBlocked(s)).toBe("ahorro de datos");
  });

  it("el interruptor de la app (data-sala-motion=reduce en un antepasado)", () => {
    const { s } = stage();
    expect(appReducedMotion(s)).toBe(false);
    document.body.setAttribute("data-sala-motion", "reduce");
    expect(sala3dBlocked(s)).toBe("movimiento reducido");
    document.body.removeAttribute("data-sala-motion");
  });
});

describe("imagen para la GPU", () => {
  it("la 2D si se pidió con CORS (ni una descarga más)", () => {
    const { img } = stage();
    expect(imageIsTextureSafe(img)).toBe(true);
    img.removeAttribute("crossorigin");
    expect(imageIsTextureSafe(img)).toBe(false);
  });

  it("sin CORS no hay 3D: ni otra descarga ni el optimizador", async () => {
    const { s, img } = stage();
    img.removeAttribute("crossorigin");
    const onState = vi.fn();
    const handle = await mountSala3D({
      stage: s, img, text: s, veil: s, canvas: document.createElement("canvas"),
      maps: { mask: "m", depth: "d" }, onState,
    });
    expect(handle).toBeNull();
    expect(onState).toHaveBeenCalledWith(false, "imagen");
  });
});

describe("piezas del motor", () => {
  it("GPU por software", () => {
    expect(isSoftwareRenderer("Google SwiftShader")).toBe(true);
    expect(isSoftwareRenderer("llvmpipe (LLVM 15.0.7, 256 bits)")).toBe(true);
    expect(isSoftwareRenderer("ANGLE (NVIDIA, NVIDIA GeForce GTX 1070)")).toBe(false);
  });

  it("anchura de la fuente: porcentaje o palabra clave", () => {
    expect(stretchPercent("87.5%")).toBe(87.5);
    expect(stretchPercent("condensed")).toBe(75);
    expect(stretchPercent("")).toBe(100);
  });

  it("el color del título se lee sin el «transparent» que pone la isla, y se repone", () => {
    const { s } = stage();
    const text = s.querySelector<HTMLElement>("[data-sala-title-text]")!;
    s.querySelector<HTMLElement>("h1")!.style.color = "rgb(242, 240, 235)";
    expect(titleColor(text)).toBe("rgb(242, 240, 235)");
    text.style.setProperty("color", "transparent");
    expect(titleColor(text)).toBe("rgb(242, 240, 235)");
    expect(text.style.color).toBe("transparent");
  });

  it("la fuente de respaldo del sistema no hace falta para el 3D (un Android puede no tenerla)", () => {
    expect(requiredFamilies('Anybody, "Anybody Fallback", "Noto Sans JP", system-ui, sans-serif')).toBe(
      'Anybody, "Noto Sans JP", system-ui, sans-serif',
    );
  });

  it("object-fit: cover centrado", () => {
    expect(coverFit(16 / 9, 1600, 900)).toEqual({ dx: 0, dy: 0, dw: 1600, dh: 900 });
    const narrow = coverFit(16 / 9, 400, 500);
    expect(narrow.dh).toBe(500);
    expect(narrow.dx).toBeCloseTo((400 - (500 * 16) / 9) / 2);
  });

  it("cada letra entera por detrás o por delante; una letra muy tapada va delante", () => {
    // Dos letras de 10×10 en una máscara de 20×10; la figura tapa entera la de la derecha.
    const w = 20, h = 10;
    const a = new Uint8ClampedArray(w * h * 4);
    for (let i = 0; i < w * h; i++) a[i * 4 + 3] = 255;
    const matte = { data: new Uint8Array(w * h), w, h };
    for (let y = 0; y < h; y++) for (let x = 10; x < w; x++) matte.data[y * w + x] = 255;
    const box = { left: 0, top: 0, width: 20, height: 10, bottom: 10 };
    const fit = { dx: 0, dy: 0, dw: 20, dh: 10 };
    const mask = { a, w, h, lines: [0], chars: [[0, 0, 10, 10], [10, 0, 10, 10]] as [number, number, number, number][] };
    const r = pickLetters(mask, matte, box, { left: 0, top: 0, bottom: 10 }, fit, 1);
    // La de la derecha quedaría tapada del todo (> 12 %): va delante. La de la izquierda no se tapa: nada pasa por delante.
    expect(r.ok).toEqual([false, false]);
    expect(r.th).toBe(2);
    // Un título que se sale de la imagen: todo delante.
    expect(pickLetters(mask, matte, box, { left: 0, top: 0, bottom: 30 }, fit, 1).ok).toEqual([false, false]);
  });

  it("una letra admite un mordisco pequeño (≤ 12 %), no una quinta parte", () => {
    const w = 20, h = 10;
    const a = new Uint8ClampedArray(w * h * 4).fill(255);
    const mask = { a, w, h, lines: [0], chars: [[0, 0, 10, 10], [10, 0, 10, 10]] as [number, number, number, number][] };
    const box = { left: 0, top: 0, width: 20, height: 10, bottom: 10 };
    const fit = { dx: 0, dy: 0, dw: 20, dh: 10 };
    // La figura tapa `rows` filas de arriba de la primera letra (10 % de la letra por fila).
    const pick = (rows: number) => {
      const matte = { data: new Uint8Array(w * h), w, h };
      for (let y = 0; y < rows; y++) for (let x = 0; x < 10; x++) matte.data[y * w + x] = 255;
      return pickLetters(mask, matte, box, { left: 0, top: 0, bottom: 10 }, fit, 1);
    };
    expect(pick(1).ok[0]).toBe(true);
    expect(pick(2).ok).toEqual([false, false]);
  });
});

describe("la sala solo lleva el 3D con mapas de su imagen", () => {
  const depth = { sourceKey: "tmdb/abc.jpg", mask: "m", depth: "d", width: 1280, height: 720 };
  const threeD = { depth, motionLabel: "Movimiento" };
  it("misma imagen: sí", () => {
    const r = salaFicha3DFor({ type: "movie", backdrop: "https://image.tmdb.org/t/p/w1280/abc.jpg" }, threeD);
    expect(r?.src).toBe("https://image.tmdb.org/t/p/w1280/abc.jpg");
  });
  it("otra imagen, sin apaisada o sin mapas: no", () => {
    expect(salaFicha3DFor({ type: "movie", backdrop: "https://image.tmdb.org/t/p/w1280/otra.jpg" }, threeD)).toBeNull();
    expect(salaFicha3DFor({ type: "book", backdrop: "https://image.tmdb.org/t/p/w1280/abc.jpg" }, threeD)).toBeNull();
    expect(salaFicha3DFor({ type: "movie", backdrop: "https://image.tmdb.org/t/p/w1280/abc.jpg" }, null)).toBeNull();
  });
});

describe("esperas de la isla y caché de imágenes", () => {
  it("al abortar, las esperas resuelven false y sueltan sus oyentes", async () => {
    const img = document.createElement("img");
    Object.defineProperty(img, "complete", { value: false });
    const remove = vi.spyOn(img, "removeEventListener");
    const ctl = new AbortController();
    const p = whenImage(img, ctl.signal);
    ctl.abort();
    await expect(p).resolves.toBe(false);
    expect(remove).toHaveBeenCalledWith("load", expect.any(Function));
    expect(remove).toHaveBeenCalledWith("error", expect.any(Function));

    const idle = new AbortController();
    const q = whenIdle(idle.signal, 60_000);
    idle.abort();
    await expect(q).resolves.toBe(false);
    await expect(whenLoaded(idle.signal)).resolves.toBe(false);
  });

  it("loadCorsImage solo comparte la carga en curso; luego la olvida", async () => {
    let finish: (() => void) | undefined;
    vi.stubGlobal("Image", class {
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      crossOrigin = "";
      decoding = "";
      set src(_v: string) {
        finish = () => this.onload?.();
      }
    });
    const a = loadCorsImage("https://image.tmdb.org/t/p/w1280/x.jpg");
    const b = loadCorsImage("https://image.tmdb.org/t/p/w1280/x.jpg");
    expect(a).toBe(b);
    expect(pendingCorsImages()).toBe(1);
    finish?.();
    await a;
    await Promise.resolve();
    expect(pendingCorsImages()).toBe(0);
  });
});
