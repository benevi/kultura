// @vitest-environment jsdom
// ============================================================
// KULTURA — Motor de la landing v2 sin WebGL (jsdom no tiene contexto):
// no rompe, la portada sigue siendo la imagen plana y los controles funcionan.
// ============================================================

import { describe, it, expect, vi, beforeAll } from "vitest";
import { cutThreshold, LETTER_MAX_FRONT, startLanding, windowCut, WORD_LETTERS, worstLetterFront, type HeroScene } from "@/components/landing/engine";
import { contrast } from "@/lib/landing/scene-color";

const scene = (n: number): HeroScene => ({
  image: `/landing/fallback/hero-${n}.jpg`, depth: `/landing/fallback/hero-${n}_d.jpg`, w: 1920, h: 1080,
  th: 0.4, fx: 0.5, fy: 0.6, layered: true, accent: "#0b93a9", caption: `Escena ${n}`, meta: "· Serie · 2025",
});

beforeAll(() => {
  vi.stubGlobal("matchMedia", (q: string) => ({ matches: q.includes("reduce"), media: q, addEventListener() {}, removeEventListener() {} }));
  vi.stubGlobal("IntersectionObserver", class { observe() {} unobserve() {} disconnect() {} });
  HTMLCanvasElement.prototype.getContext = (() => null) as unknown as HTMLCanvasElement["getContext"];
});

function mount() {
  document.body.innerHTML = `
    <div class="kl"><canvas class="kl-gl"></canvas>
      <section class="kl-stage"><img class="kl-ph" src="/landing/fallback/hero-0.jpg">
        <canvas class="kl-bg"></canvas><h1 class="kl-word">KULTURA</h1><canvas class="kl-fg"></canvas>
        <p class="kl-cap"></p><span class="kl-sr" data-cap-live aria-live="polite"></span>
        <div class="kl-segs"><button data-i="0"><i></i></button><button data-i="1"><i></i></button>
          <button class="kl-pause" data-pause="Pausar" data-play="Reanudar"><span data-icon="pause"></span><span data-icon="play" hidden></span></button></div>
      </section>
      <div class="kl-hold-wrap"><div class="kl-win kl-holdable" data-img="/a.jpg" data-depth="/a_d.jpg" data-w="2" data-h="3" data-altimg="/b.jpg" data-altdepth="/b_d.jpg" data-altw="2" data-alth="3"><span class="kl-who" aria-hidden="true">Lucía está con Dune</span></div>
        <span class="kl-sr" id="kl-who-live" aria-live="polite" data-text="Lucía está con Dune"></span></div>
    </div>`;
  return document.querySelector<HTMLElement>(".kl")!;
}

describe("motor de la landing sin WebGL", () => {
  it("arranca, pinta el pie de la escena y se desmonta sin errores", () => {
    const root = mount();
    const stop = startLanding(root, [scene(0), scene(1)]);
    expect(root.querySelector(".kl-cap")!.textContent).toContain("Escena 0");
    expect(root.querySelector(".kl-stage")!.hasAttribute("data-gl")).toBe(false);
    expect(root.querySelector(".kl-win")!.hasAttribute("data-gl")).toBe(false);
    stop();
  });

  it("el botón toma fondo y tinta por contraste (A5)", () => {
    const root = mount();
    const stop = startLanding(root, [scene(0)]);
    // #0b93a9 con tinta clara daba 3,25:1: el motor ajusta el fondo.
    expect(root.style.getPropertyValue("--scene")).toBe("#0b93a9");
    expect(root.style.getPropertyValue("--scene-btn")).not.toBe("");
    const ink = root.style.getPropertyValue("--scene-ink");
    expect(ink).not.toBe("");
    expect(contrast(root.style.getPropertyValue("--scene-btn"), ink)).toBeGreaterThanOrEqual(4.5);
    stop();
  });

  it("los segmentos cambian de escena y la imagen plana la sigue", () => {
    const root = mount();
    const stop = startLanding(root, [scene(0), scene(1)]);
    const live = root.querySelector("[data-cap-live]")!;
    // A19: el pie visible no se anuncia; la región, vacía hasta que alguien elige.
    expect(root.querySelector(".kl-cap")!.hasAttribute("aria-live")).toBe(false);
    expect(live.textContent).toBe("");
    root.querySelector<HTMLButtonElement>('[data-i="1"]')!.click();
    expect(root.querySelector(".kl-cap")!.textContent).toContain("Escena 1");
    expect(live.textContent).toContain("Escena 1");
    expect(root.querySelector<HTMLImageElement>(".kl-stage img")!.getAttribute("src")).toBe("/landing/fallback/hero-1.jpg");
    expect(root.querySelector('[data-i="1"]')!.getAttribute("aria-current")).toBe("true");
    stop();
  });

  it("el título de otro idioma conserva su `lang` al cambiar de escena (WCAG 3.1.2)", () => {
    const root = mount();
    const stop = startLanding(root, [scene(0), { ...scene(1), caption: "葬送のフリーレン", captionLang: "ja" }]);
    root.querySelector<HTMLButtonElement>('[data-i="1"]')!.click();
    const cap = root.querySelector(".kl-cap")!;
    expect(cap.querySelector('[lang="ja"]')!.textContent).toBe("葬送のフリーレン");
    expect(cap.querySelector(".f")!.textContent).toBe("· Serie · 2025");
    const live = root.querySelector("[data-cap-live]")!;
    expect(live.querySelector('[lang="ja"]')!.textContent).toBe("葬送のフリーレン");
    expect(live.textContent).toBe("葬送のフリーレン · Serie · 2025");
    root.querySelector<HTMLButtonElement>('[data-i="0"]')!.click();
    expect(cap.querySelector("[lang]")).toBeNull();
    stop();
  });

  it("con «reducir movimiento» el paso automático empieza en pausa", () => {
    const root = mount();
    const stop = startLanding(root, [scene(0), scene(1)]);
    const pause = root.querySelector<HTMLButtonElement>(".kl-pause")!;
    // El nombre dice la acción; sin `aria-pressed`, que lo contradiría.
    expect(pause.hasAttribute("aria-pressed")).toBe(false);
    expect(pause.getAttribute("aria-label")).toBe("Reanudar");
    pause.click();
    expect(pause.getAttribute("aria-label")).toBe("Pausar");
    stop();
  });

  it("mantener pulsado con el teclado alterna la tarjeta de amigos", () => {
    const root = mount();
    const stop = startLanding(root, [scene(0)]);
    const card = root.querySelector<HTMLElement>(".kl-holdable")!;
    const who = root.querySelector("#kl-who-live")!;
    // A21: oculta, la región (fuera del botón) está vacía; al mostrarse, lo anuncia.
    expect(who.textContent).toBe("");
    expect(card.querySelector(".kl-who")!.textContent).toBe("Lucía está con Dune");
    card.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    expect(card.classList.contains("is-on")).toBe(true);
    expect(card.getAttribute("aria-pressed")).toBe("true");
    expect(who.textContent).toBe("Lucía está con Dune");
    stop();
  });

  it("el clic de un lector de pantalla (sin pulsación real) también la alterna", () => {
    const root = mount();
    const stop = startLanding(root, [scene(0)]);
    const card = root.querySelector<HTMLElement>(".kl-holdable")!;
    card.dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 0 }));
    expect(card.getAttribute("aria-pressed")).toBe("true");
    stop();
  });

  it("con «Sala», un clic corto la muestra y el siguiente la oculta; sin «Sala», no (En6g)", () => {
    const tap = (el: HTMLElement) => {
      el.dispatchEvent(new Event("pointerdown", { bubbles: true }));
      el.dispatchEvent(new Event("pointerup", { bubbles: true }));
    };
    const root = mount();
    root.classList.add("is-sala");
    let stop = startLanding(root, [scene(0)]);
    let card = root.querySelector<HTMLElement>(".kl-holdable")!;
    tap(card);
    expect(card.getAttribute("aria-pressed")).toBe("true");
    expect(root.querySelector("#kl-who-live")!.textContent).toBe("Lucía está con Dune");
    tap(card);
    expect(card.getAttribute("aria-pressed")).toBe("false");
    stop();

    const today = mount();
    stop = startLanding(today, [scene(0)]);
    card = today.querySelector<HTMLElement>(".kl-holdable")!;
    tap(card);
    expect(card.getAttribute("aria-pressed")).not.toBe("true");
    stop();
  });

  it("arrancar dos veces (StrictMode) no pierde el texto de la tarjeta", () => {
    const root = mount();
    startLanding(root, [scene(0)])();
    const stop = startLanding(root, [scene(0)]);
    const card = root.querySelector<HTMLElement>(".kl-holdable")!;
    card.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    expect(root.querySelector("#kl-who-live")!.textContent).toBe("Lucía está con Dune");
    stop();
  });
});

describe("umbral de la capa delantera", () => {
  // Mapa de 10×10 en escala de grises (RGBA); la franja del nombre son las filas 3-5.
  const depth = (f: (x: number, y: number) => number) => {
    const px = new Uint8ClampedArray(10 * 10 * 4);
    for (let y = 0; y < 10; y++) for (let x = 0; x < 10; x++) px[(y * 10 + x) * 4] = Math.round(f(x, y) * 255);
    return px;
  };

  it("conserva el umbral semanal si ya corta limpio", () => {
    expect(cutThreshold(depth((x) => (x < 2 ? 0.9 : 0.05)), 10, 10, 0.4)).toBe(0.4);
  });

  it("busca otro umbral si el semanal cae en zona dudosa", () => {
    const t = cutThreshold(depth((x) => (x < 2 ? 0.9 : 0.45)), 10, 10, 0.4);
    expect(t).not.toBeNull();
    expect(t!).toBeGreaterThan(0.53);
    expect(t!).toBeLessThan(0.82);
  });

  it("sin recorte si la figura taparía casi todo el nombre", () => {
    expect(cutThreshold(depth((x) => (x < 1 ? 0.05 : 0.9)), 10, 10, 0.4)).toBeNull();
  });

  it("acepta que la figura tape hasta el 60 % del nombre, no más", () => {
    // 5 de 10 columnas delante (50 %): vale.
    expect(cutThreshold(depth((x) => (x < 5 ? 0.9 : 0.05)), 10, 10, 0.4)).toBe(0.4);
    // 7 de 10 (70 %): ningún umbral lo deja por debajo del 60 %.
    expect(cutThreshold(depth((x) => (x < 7 ? 0.9 : 0.05)), 10, 10, 0.4)).toBeNull();
  });

  it("tolera hasta un 15 % de píxeles dudosos", () => {
    // Mapa de 20 columnas: con 3 dudosas de 20 (15 %) el umbral semanal vale;
    // con 4 (20 %) se descarta y se busca otro lejos de ellas.
    const wide = (bad: number) => {
      const px = new Uint8ClampedArray(20 * 10 * 4);
      for (let y = 0; y < 10; y++) for (let x = 0; x < 20; x++) {
        const v = x < 4 ? 0.9 : x < 4 + bad ? 0.4 : 0.05;
        px[(y * 20 + x) * 4] = Math.round(v * 255);
      }
      return px;
    };
    expect(cutThreshold(wide(3), 20, 10, 0.4)).toBe(0.4);
    const t = cutThreshold(wide(4), 20, 10, 0.4);
    expect(t).not.toBeNull();
    expect(Math.abs(t! - 0.4)).toBeGreaterThan(0.08);
  });

  it("sin recorte si no hay figura separable", () => {
    expect(cutThreshold(depth(() => 0.43), 10, 10, 0.4)).toBeNull();
  });

  it("solo cuenta la franja del nombre (27-60 % del alto)", () => {
    expect(cutThreshold(depth((x, y) => (y >= 3 && y < 6 ? (x < 2 ? 0.9 : 0.05) : 0.41)), 10, 10, 0.4)).toBe(0.4);
  });
});

describe("worstLetterFront: ninguna letra de KULTURA se pierde", () => {
  // Mapa de 200x100 con la figura entre dos columnas; la palabra ocupa todo el
  // ancho y la franja central.
  const map = (from: number, to: number) => {
    const px = new Uint8ClampedArray(200 * 100 * 4);
    for (let y = 0; y < 100; y++) for (let x = 0; x < 200; x++) px[(y * 200 + x) * 4] = x >= from && x < to ? 230 : 10;
    return px;
  };
  const box = { w: 1000, h: 500, left: 0, top: 150, width: 1000, height: 200 };
  const worst = (px: Uint8ClampedArray, b = box, f: [number, number] = [0.5, 0.5]) => worstLetterFront(px, 200, 100, 0.5, 2, f, b);

  it("las letras cubren la palabra entera, sin huecos", () => {
    expect(WORD_LETTERS).toHaveLength(7);
    expect(WORD_LETTERS[0][0]).toBe(0);
    expect(WORD_LETTERS[6][1]).toBe(1);
    WORD_LETTERS.slice(1).forEach(([a], i) => expect(a).toBe(WORD_LETTERS[i][1]));
  });

  it("una figura estrecha que tapa la «L» entera pasa el límite, aunque tape poco del total", () => {
    // La «L» va del 31 al 41 % del ancho: menos del 12 % de la franja.
    expect(worst(map(62, 84))).toBeGreaterThan(0.9);
    expect(cutThreshold(map(62, 84), 200, 100, 0.5)).not.toBeNull();
  });

  it("si solo roza una letra, la figura puede ir delante", () => {
    const w = worst(map(190, 200));
    expect(w).toBeGreaterThan(0);
    expect(w).toBeLessThanOrEqual(LETTER_MAX_FRONT);
    expect(worst(map(0, 0))).toBe(0);
  });

  it("sigue el recorte de la imagen: en una ventana cuadrada manda el foco", () => {
    // Ventana 1:1 con imagen 2:1: con el foco a la izquierda se ve la mitad izquierda.
    const sq = { w: 500, h: 500, left: 0, top: 200, width: 500, height: 100 };
    const right = map(120, 200);
    expect(worst(right, sq, [0, 0.5])).toBe(0);
    expect(worst(right, sq, [1, 0.5])).toBeGreaterThan(0.9);
  });
});

describe("windowCut (En5a)", () => {
  it("lee --kl-cut de la raíz: 18 hoy, 0 con «Sala», 18 sin variable", () => {
    const el = document.createElement("div");
    document.body.appendChild(el);
    expect(windowCut(el)).toBe(18);
    el.style.setProperty("--kl-cut", "0");
    expect(windowCut(el)).toBe(0);
    el.style.setProperty("--kl-cut", "18");
    expect(windowCut(el)).toBe(18);
    el.style.setProperty("--kl-cut", "x");
    expect(windowCut(el)).toBe(18);
    el.remove();
  });
});
