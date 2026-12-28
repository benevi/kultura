"use client";

import * as React from "react";
import { SalaToggleButton } from "@/components/sala/SalaToggleButton";
import type { SalaDepth } from "@/lib/sala/depth-map";
import { SALA_3D_OFF_QUERIES, sala3dBlocked } from "./conditions";
import type { Sala3DHandle } from "./engine";
import { whenIdle, whenImage, whenLoaded, whenVisible } from "./waits";

/**
 * La isla del 3D de la sala de la ficha (fase 8.5, 3D-3a; bandera
 * `SALA_FICHA_3D`). El servidor ya pintó la sala 2D entera (imagen, velo,
 * `h1`); esto solo añade, si se puede, el lienzo encima.
 *
 * No hace nada hasta que se cumple todo: la página cargada (`load`), un rato
 * libre (`requestIdleCallback`, o 1,5 s), la sala a la vista, su imagen ya
 * cargada y la entrada del título terminada, y nada que lo apague
 * (`conditions.ts`). Entonces pide el motor (`import()`, un trozo aparte) y
 * los dos mapas (sin CORS en la imagen 2D, no hay 3D). Si se desmonta antes,
 * las esperas se cancelan (`waits.ts`). El lienzo entra con un fundido de 200 ms después de su
 * primer fotograma: antes no hay nada encima de la imagen 2D.
 *
 * Si el sistema o la app piden menos movimiento (o más contraste) con el 3D
 * ya montado, se desmonta al momento. En pantallas táctiles hay deriva
 * automática, y con ella el botón «Movimiento» para pararla (WCAG 2.2.2).
 * Donde el navegador da la orientación sin pedir permiso, el motor usa el
 * giroscopio en vez de la deriva (3D-3b, sin botón); «Movimiento» lo para
 * igual: en pausa no se escucha el sensor.
 *
 * Si no llega a montarse, el porqué queda en `data-sala3d-why` de la sala (o el
 * paso en el que espera). Con `?3d=motivo` en la dirección se enseña en la
 * pantalla: en el móvil de otra persona no hay consola que mirar.
 */
export interface SalaFicha3DGateProps {
  depth: SalaDepth;
  /** Texto del botón que para y reanuda la deriva automática. */
  motionLabel: string;
}

const FADE_MS = 200;

/** `?3d=motivo`: enseñar por qué no hay 3D. */
const wantsReason = () => new URLSearchParams(window.location.search).get("3d") === "motivo";

async function animationsDone(el: HTMLElement): Promise<void> {
  if (typeof el.getAnimations !== "function") return;
  await Promise.all(el.getAnimations({ subtree: true }).map((a) => a.finished.catch(() => undefined)));
}

export function SalaFicha3DGate({ depth, motionLabel }: SalaFicha3DGateProps) {
  const ref = React.useRef<HTMLDivElement>(null);
  const handleRef = React.useRef<Sala3DHandle | null>(null);
  const [ambient, setAmbient] = React.useState(false);
  const [paused, setPaused] = React.useState(false);
  const [reason, setReason] = React.useState<string | null>(null);

  React.useEffect(() => {
    const stage = ref.current?.closest<HTMLElement>("[data-sala-stage]");
    const img = stage?.querySelector<HTMLImageElement>(".sala-stage-image img");
    const heading = stage?.querySelector<HTMLElement>(":scope > .sala-stage-heading");
    const text = heading?.querySelector<HTMLElement>("[data-sala-title-text]");
    const veil = stage?.querySelector<HTMLElement>(":scope > .sala-stage-veil");
    const say = (why: string) => {
      if (stage) stage.dataset.sala3dWhy = why;
      if (wantsReason()) setReason(why);
    };
    if (!stage || !img || !heading || !text || !veil) return say("falta una pieza de la sala");
    const blocked = sala3dBlocked(stage);
    if (blocked) return say(blocked);

    let dead = false;
    // Cancela las esperas pendientes (oyentes, observador, `requestIdleCallback`) al desmontar.
    const waits = new AbortController();
    const signal = waits.signal;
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
      waits.abort();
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
      say("esperando a que cargue la página");
      if (!(await whenLoaded(signal)) || !(await whenIdle(signal))) return;
      say("esperando a que la sala esté a la vista");
      if (!(await whenVisible(stage, signal))) return;
      say("esperando la imagen");
      if (!(await whenImage(img, signal))) {
        if (!dead) say("la imagen no cargó");
        return;
      }
      say("esperando a que acabe la entrada");
      await animationsDone(stage);
      if (dead) return;
      const late = sala3dBlocked(stage);
      if (late) return say(late);
      say("descargando el motor");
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
      say("montando");
      const handle = await mountSala3D({
        stage,
        img,
        text,
        veil,
        canvas: c,
        maps: { mask: depth.mask, depth: depth.depth },
        onState: (on, why) => {
          if (dead) return;
          say(on ? "en marcha" : (why ?? "apagado"));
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
    })().catch((e: unknown) => {
      // Sin 3D la sala 2D sigue entera: se retira lo a medias y se deja dicho el porqué.
      if (dead) return;
      teardown();
      say(`error: ${e instanceof Error ? e.message : String(e)}`);
    });

    return teardown;
  }, [depth.mask, depth.depth]);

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
      {reason ? (
        <p lang="es" className="mt-2 max-w-60 bg-black p-2 text-sm text-white">
          3D: {reason}
        </p>
      ) : null}
    </div>
  );
}
