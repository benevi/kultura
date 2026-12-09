"use client";

import * as React from "react";
import { SalaToggleButton } from "@/components/sala/SalaToggleButton";
import type { SalaDepth } from "@/lib/sala/depth-map";
import { SALA_3D_OFF_QUERIES, sala3dBlocked } from "./conditions";
import type { Sala3DHandle } from "./engine";
import { whenIdle, whenImage, whenLoaded, whenVisible } from "./waits";
import { gyroAvailable, requestGyroPermission } from "./gyro";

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
 *
 * 3D-3b: en pantallas táctiles con el sensor declarado y en contexto seguro,
 * el botón «Mover con el móvil». Solo al pulsarlo se pide el permiso de iOS
 * (en el mismo clic) y se escucha la orientación; se apaga con otro toque.
 * Con el giroscopio no hay deriva; «Movimiento» lo sigue parando todo. La
 * elección no se recuerda: cada visita empieza sin sensor.
 */
export interface Sala3DLabels {
  /** El botón que para y reanuda el movimiento. */
  motion: string;
  /** El botón del giroscopio. */
  gyro: string;
  /** Avisos del giroscopio. */
  gyroDenied: string;
  gyroNoData: string;
  /** Solo en desarrollo: fuera de HTTPS el botón no aparece en producción. */
  gyroHttps: string;
}

export interface SalaFicha3DGateProps {
  depth: SalaDepth;
  labels: Sala3DLabels;
}

const FADE_MS = 200;

async function animationsDone(el: HTMLElement): Promise<void> {
  if (typeof el.getAnimations !== "function") return;
  await Promise.all(el.getAnimations({ subtree: true }).map((a) => a.finished.catch(() => undefined)));
}

export function SalaFicha3DGate({ depth, labels }: SalaFicha3DGateProps) {
  const ref = React.useRef<HTMLDivElement>(null);
  const handleRef = React.useRef<Sala3DHandle | null>(null);
  const [ambient, setAmbient] = React.useState(false);
  const [paused, setPaused] = React.useState(false);
  // Botón del giroscopio: táctil con el sensor declarado; fuera de HTTPS, solo en desarrollo (para avisar).
  const [gyroOffered, setGyroOffered] = React.useState(false);
  const [gyroOn, setGyroOn] = React.useState(false);
  const [gyroNote, setGyroNote] = React.useState("");

  React.useEffect(() => {
    const stage = ref.current?.closest<HTMLElement>("[data-sala-stage]");
    const img = stage?.querySelector<HTMLImageElement>(".sala-stage-image img");
    const heading = stage?.querySelector<HTMLElement>(":scope > .sala-stage-heading");
    const text = heading?.querySelector<HTMLElement>("[data-sala-title-text]");
    const veil = stage?.querySelector<HTMLElement>(":scope > .sala-stage-veil");
    if (!stage || !img || !heading || !text || !veil || sala3dBlocked(stage)) return;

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
      setGyroOffered(false);
      setGyroOn(false);
      setGyroNote("");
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
      if (!(await whenLoaded(signal)) || !(await whenIdle(signal))) return;
      if (!(await whenVisible(stage, signal)) || !(await whenImage(img, signal))) return;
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
      setGyroOffered(gyroAvailable() && (window.isSecureContext || process.env.NODE_ENV === "development"));
    })();

    return teardown;
  }, [depth.mask, depth.depth]);

  React.useEffect(() => {
    handleRef.current?.setPaused(paused);
  }, [paused]);

  const toggleGyro = () => {
    const handle = handleRef.current;
    if (!handle) return;
    if (gyroOn) {
      handle.disableGyro();
      setGyroOn(false);
      return;
    }
    setGyroNote("");
    if (!window.isSecureContext) {
      setGyroNote(labels.gyroHttps);
      return;
    }
    // El permiso de iOS, en el mismo clic: antes de cualquier otra espera.
    void requestGyroPermission().then(async (permission) => {
      if (permission !== "granted") return setGyroNote(labels.gyroDenied);
      const current = handleRef.current;
      if (!current) return;
      if (await current.enableGyro()) {
        if (handleRef.current === current) setGyroOn(true);
      } else if (handleRef.current === current) {
        setGyroNote(labels.gyroNoData);
      }
    });
  };

  return (
    <div ref={ref} data-sala-3d-gate="" className="absolute end-3 top-3 z-10 flex flex-col items-end gap-2">
      {ambient || gyroOffered ? (
        <div className="flex flex-wrap justify-end gap-2">
          {gyroOffered ? (
            <SalaToggleButton pressed={gyroOn} onClick={toggleGyro}>
              {labels.gyro}
            </SalaToggleButton>
          ) : null}
          {ambient ? (
            <SalaToggleButton pressed={!paused} onClick={() => setPaused((p) => !p)}>
              {labels.motion}
            </SalaToggleButton>
          ) : null}
        </div>
      ) : null}
      <p role="status" className="max-w-[16rem] bg-black/80 px-3 py-1.5 text-end text-sm text-white empty:hidden">
        {gyroNote}
      </p>
    </div>
  );
}
