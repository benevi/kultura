"use client";

import * as React from "react";
import { SalaToggleButton } from "@/components/sala/SalaToggleButton";
import type { SalaDepth } from "@/lib/sala/depth-map";
import { SALA_3D_OFF_QUERIES, sala3dBlocked } from "./conditions";
import type { Sala3DHandle } from "./engine";

/**
 * La isla del 3D de la sala de la ficha (fase 8.5, 3D-3a; bandera
 * `SALA_FICHA_3D`). El servidor ya pintó la sala 2D entera (imagen, velo,
 * `h1`); esto solo añade, si se puede, el lienzo encima.
 *
 * No hace nada hasta que se cumple todo: la página cargada (`load`), un rato
 * libre (`requestIdleCallback`, o 1,5 s), la sala a la vista, su imagen ya
 * cargada y la entrada del título terminada, y nada que lo apague
 * (`conditions.ts`). Entonces pide el motor (`import()`, un trozo aparte) y
 * los dos mapas. El lienzo entra con un fundido de 200 ms después de su
 * primer fotograma: antes no hay nada encima de la imagen 2D.
 *
 * Si el sistema o la app piden menos movimiento (o más contraste) con el 3D
 * ya montado, se desmonta al momento. En pantallas táctiles hay deriva
 * automática, y con ella el botón «Movimiento» para pararla (WCAG 2.2.2).
 */
export interface SalaFicha3DGateProps {
  depth: SalaDepth;
  /** La URL original de la imagen de la sala (la de `SalaFichaImage`). */
  src: string;
  /** Texto del botón que para y reanuda la deriva automática. */
  motionLabel: string;
}

const FADE_MS = 200;

function whenLoaded(): Promise<void> {
  if (document.readyState === "complete") return Promise.resolve();
  return new Promise((r) => window.addEventListener("load", () => r(), { once: true }));
}

function whenIdle(): Promise<void> {
  return new Promise((r) => {
    const ric = (window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number }).requestIdleCallback;
    if (ric) ric(() => r(), { timeout: 1500 });
    else window.setTimeout(r, 1500);
  });
}

function whenVisible(el: Element): Promise<void> {
  if (typeof IntersectionObserver === "undefined") return Promise.resolve();
  return new Promise((r) => {
    const io = new IntersectionObserver((es) => {
      if (es.some((e) => e.isIntersecting)) {
        io.disconnect();
        r();
      }
    });
    io.observe(el);
  });
}

function whenImage(img: HTMLImageElement): Promise<boolean> {
  if (img.complete) return Promise.resolve(img.naturalWidth > 0);
  return new Promise((r) => {
    img.addEventListener("load", () => r(true), { once: true });
    img.addEventListener("error", () => r(false), { once: true });
  });
}

async function animationsDone(el: HTMLElement): Promise<void> {
  if (typeof el.getAnimations !== "function") return;
  await Promise.all(el.getAnimations({ subtree: true }).map((a) => a.finished.catch(() => undefined)));
}

export function SalaFicha3DGate({ depth, src, motionLabel }: SalaFicha3DGateProps) {
  const ref = React.useRef<HTMLDivElement>(null);
  const handleRef = React.useRef<Sala3DHandle | null>(null);
  const [ambient, setAmbient] = React.useState(false);
  const [paused, setPaused] = React.useState(false);

  React.useEffect(() => {
    const stage = ref.current?.closest<HTMLElement>("[data-sala-stage]");
    const img = stage?.querySelector<HTMLImageElement>(".sala-stage-image img");
    const heading = stage?.querySelector<HTMLElement>(":scope > .sala-stage-heading");
    const text = heading?.querySelector<HTMLElement>("[data-sala-title-text]");
    const veil = stage?.querySelector<HTMLElement>(":scope > .sala-stage-veil");
    if (!stage || !img || !heading || !text || !veil || sala3dBlocked(stage)) return;

    let dead = false;
    let canvas: HTMLCanvasElement | null = null;
    let inkTimer = 0;
    const offs: (() => void)[] = [];

    const showTitle = () => {
      window.clearTimeout(inkTimer);
      text.style.removeProperty("color");
    };
    const teardown = () => {
      if (dead) return;
      dead = true;
      offs.forEach((fn) => fn());
      handleRef.current?.destroy();
      handleRef.current = null;
      canvas?.remove();
      showTitle();
      delete stage.dataset.sala3d;
      setAmbient(false);
    };

    // Menos movimiento o más contraste, ya montado: fuera al momento (sin recargar).
    for (const q of SALA_3D_OFF_QUERIES) {
      const mq = window.matchMedia(q);
      const onChange = () => mq.matches && teardown();
      mq.addEventListener?.("change", onChange);
      offs.push(() => mq.removeEventListener?.("change", onChange));
    }
    if (typeof MutationObserver !== "undefined") {
      const mo = new MutationObserver(() => sala3dBlocked(stage) === "movimiento reducido" && teardown());
      mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-sala-motion"], subtree: true });
      offs.push(() => mo.disconnect());
    }

    void (async () => {
      await whenLoaded();
      await whenIdle();
      if (dead) return;
      await whenVisible(stage);
      if (dead || !(await whenImage(img))) return;
      await animationsDone(stage);
      if (dead || sala3dBlocked(stage)) return;
      const { mountSala3D } = await import("./engine");
      if (dead) return;
      const c = document.createElement("canvas");
      c.setAttribute("aria-hidden", "true");
      c.setAttribute("role", "presentation");
      c.dataset.sala3dCanvas = "";
      // Por el CSSOM (la CSP no deja atributos `style`): encima del velo, debajo del título real.
      Object.assign(c.style, {
        position: "absolute",
        inset: "0",
        display: "block",
        width: "100%",
        height: "100%",
        pointerEvents: "none",
        opacity: "0",
        transition: `opacity ${FADE_MS}ms ease-out`,
      });
      stage.insertBefore(c, heading);
      canvas = c;
      const handle = await mountSala3D({
        stage,
        img,
        src,
        text,
        veil,
        canvas: c,
        maps: { mask: depth.mask, depth: depth.depth },
        onState: (on) => {
          if (dead) return;
          if (on) {
            c.style.opacity = "1";
            stage.dataset.sala3d = "on";
            // La tinta del h1 se apaga cuando el lienzo ya lo pinta (sigue en el árbol y se puede seleccionar).
            window.clearTimeout(inkTimer);
            inkTimer = window.setTimeout(() => text.style.setProperty("color", "transparent"), FADE_MS);
          } else {
            showTitle();
            c.style.opacity = "0";
            delete stage.dataset.sala3d;
          }
        },
      });
      if (!handle) {
        c.remove();
        canvas = null;
        return;
      }
      if (dead) {
        handle.destroy();
        c.remove();
        return;
      }
      handleRef.current = handle;
      setAmbient(handle.ambient);
    })();

    return teardown;
  }, [depth.mask, depth.depth, src]);

  React.useEffect(() => {
    handleRef.current?.setPaused(paused);
  }, [paused]);

  return (
    <div ref={ref} data-sala-3d-gate="" className="absolute end-3 top-3 z-10">
      {ambient ? (
        <SalaToggleButton pressed={!paused} onClick={() => setPaused((p) => !p)}>
          {motionLabel}
        </SalaToggleButton>
      ) : null}
    </div>
  );
}
