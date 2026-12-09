// ============================================================
// KULTURA — Las esperas de la isla del 3D de la ficha (fase 8.5, 3D-3a).
// Todas aceptan un `AbortSignal`: si la isla se desmonta antes de montar el
// motor, se quitan sus oyentes, el observador y el `requestIdleCallback`, y
// resuelven `false`. `true` = se puede seguir.
// ============================================================

type Idle = Window & {
  requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number;
  cancelIdleCallback?: (id: number) => void;
};

/** Ejecuta `start` salvo que ya esté abortado; al abortar, limpia y resuelve `false`. */
function abortable(signal: AbortSignal, start: (done: (ok: boolean) => void) => () => void): Promise<boolean> {
  if (signal.aborted) return Promise.resolve(false);
  return new Promise((resolve) => {
    let cleanup: () => void = () => undefined;
    const finish = (ok: boolean) => {
      signal.removeEventListener("abort", onAbort);
      cleanup();
      resolve(ok);
    };
    const onAbort = () => finish(false);
    signal.addEventListener("abort", onAbort, { once: true });
    cleanup = start(finish);
  });
}

/** La página entera cargada (`load`). */
export function whenLoaded(signal: AbortSignal): Promise<boolean> {
  if (document.readyState === "complete") return Promise.resolve(!signal.aborted);
  return abortable(signal, (done) => {
    const on = () => done(true);
    window.addEventListener("load", on, { once: true });
    return () => window.removeEventListener("load", on);
  });
}

/** Un rato libre (`requestIdleCallback` con 1,5 s de tope; sin él, 1,5 s). */
export function whenIdle(signal: AbortSignal, timeout = 1500): Promise<boolean> {
  return abortable(signal, (done) => {
    const w = window as Idle;
    if (w.requestIdleCallback && w.cancelIdleCallback) {
      const id = w.requestIdleCallback(() => done(true), { timeout });
      return () => w.cancelIdleCallback?.(id);
    }
    const id = window.setTimeout(() => done(true), timeout);
    return () => window.clearTimeout(id);
  });
}

/** El elemento a la vista. */
export function whenVisible(el: Element, signal: AbortSignal): Promise<boolean> {
  if (typeof IntersectionObserver === "undefined") return Promise.resolve(!signal.aborted);
  return abortable(signal, (done) => {
    const io = new IntersectionObserver((es) => {
      if (es.some((e) => e.isIntersecting)) done(true);
    });
    io.observe(el);
    return () => io.disconnect();
  });
}

/** La imagen cargada (`false` si falla). */
export function whenImage(img: HTMLImageElement, signal: AbortSignal): Promise<boolean> {
  if (img.complete) return Promise.resolve(!signal.aborted && img.naturalWidth > 0);
  return abortable(signal, (done) => {
    const ok = () => done(true);
    const ko = () => done(false);
    img.addEventListener("load", ok, { once: true });
    img.addEventListener("error", ko, { once: true });
    return () => {
      img.removeEventListener("load", ok);
      img.removeEventListener("error", ko);
    };
  });
}
