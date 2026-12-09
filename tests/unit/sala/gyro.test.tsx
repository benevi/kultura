// @vitest-environment jsdom
// ============================================================
// Fase 8.5 · 3D-3b: el giroscopio de la sala de la ficha. Las cuentas del
// spike (zona muerta, ±12°, recentrado, ejes con el móvil apaisado), el
// permiso de iOS solo en el clic, y el botón «Mover con el móvil»: solo en
// táctil con el sensor y el 3D montado, nunca con movimiento reducido, y sin
// guardar ni enviar la inclinación a ninguna parte.
// ============================================================

import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  GYRO_DEAD,
  GYRO_RANGE,
  gyroAvailable,
  gyroState,
  gyroTarget,
  requestGyroPermission,
} from "@/components/media/sala/three-d/gyro";

const handle = vi.hoisted(() => ({
  ambient: true,
  setPaused: vi.fn(),
  enableGyro: vi.fn(async () => true),
  disableGyro: vi.fn(),
  sync: vi.fn(),
  stats: vi.fn(),
  destroy: vi.fn(),
}));
vi.mock("@/components/media/sala/three-d/engine", () => ({
  mountSala3D: vi.fn(async (o: { onState: (on: boolean) => void }) => {
    o.onState(true);
    return handle;
  }),
}));
vi.mock("@/components/media/sala/three-d/waits", () => ({
  whenLoaded: async () => true,
  whenIdle: async () => true,
  whenVisible: async () => true,
  whenImage: async () => true,
}));

import { SalaFicha3DGate, type Sala3DLabels } from "@/components/media/sala/three-d/SalaFicha3DGate";

const labels: Sala3DLabels = {
  motion: "Movimiento",
  gyro: "Mover con el móvil",
  gyroDenied: "Sin permiso para el sensor de movimiento.",
  gyroNoData: "Este móvil no da datos de orientación.",
  gyroHttps: "El sensor de movimiento necesita HTTPS.",
};
const depth = { sourceKey: "tmdb/abc.jpg", mask: "https://abc.supabase.co/m.png", depth: "https://abc.supabase.co/d.jpg", width: 1280, height: 720 };

let media: Record<string, boolean> = {};
beforeEach(() => {
  media = { "(pointer: coarse)": true };
  vi.stubGlobal("matchMedia", (q: string) => ({ matches: Boolean(media[q]), media: q, addEventListener() {}, removeEventListener() {} }));
  vi.stubGlobal("DeviceOrientationEvent", class {});
  vi.stubGlobal("isSecureContext", true);
  Object.values(handle).forEach((f) => typeof f === "function" && f.mockClear());
  handle.enableGyro.mockImplementation(async () => true);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  document.body.innerHTML = "";
  localStorage.clear();
});

function mount() {
  document.body.innerHTML = `
    <div data-sala-stage="image" class="sala-stage">
      <div class="sala-stage-image"><img alt="" src="https://image.tmdb.org/t/p/w1280/abc.jpg" crossorigin="anonymous"></div>
      <div aria-hidden="true" class="sala-stage-veil"></div>
      <h1 class="sala-stage-heading"><span data-sala-title-text="">Parásitos</span></h1>
      <div id="isla"></div>
    </div>`;
  return render(<SalaFicha3DGate depth={depth} labels={labels} />, { container: document.getElementById("isla")! });
}

describe("cuentas del giroscopio (las del spike)", () => {
  it("se recentra en la primera lectura, con zona muerta de 1,5° y giro completo a ±12°", () => {
    const s = gyroState();
    expect(gyroTarget(s, 40, 5, 0, 0)).toEqual([0, 0]);
    expect(gyroTarget(s, 40, 5 + GYRO_DEAD - 0.1, 0, 0)).toEqual([0, 0]);
    const [x] = gyroTarget(s, 40, 5 + 7.5, 0, 0)!;
    expect(x).toBeCloseTo(6 / GYRO_RANGE, 5);
    expect(gyroTarget(s, 40 + 60, 5 + 60, 0, 0)).toEqual([1, 1]);
    expect(gyroTarget(s, 40 - 60, 5 - 60, 0, 0)).toEqual([-1, -1]);
  });

  it("con el móvil apaisado se intercambian los ejes", () => {
    const s = gyroState();
    gyroTarget(s, 0, 0, 90, 0);
    const [x, y] = gyroTarget(s, 13.5, 0, 90, 0)!;
    expect(x).toBeCloseTo(1, 5);
    expect(y).toBe(0);
  });

  it("el centro sigue despacio a la postura (constante de 30 s)", () => {
    const s = gyroState();
    gyroTarget(s, 0, 0, 0, 0);
    let x = 0;
    for (let t = 1000; t <= 120_000; t += 1000) x = gyroTarget(s, 0, 10, 0, t)![0];
    expect(x).toBe(0);
  });

  it("una lectura vacía (sin sensor) no cuenta", () => {
    expect(gyroTarget(gyroState(), null, null, 0, 0)).toBeNull();
    expect(gyroTarget(gyroState(), Number.NaN, 1, 0, 0)).toBeNull();
  });
});

describe("disponibilidad y permiso", () => {
  it("solo en táctil con el evento declarado", () => {
    expect(gyroAvailable()).toBe(true);
    media = {};
    expect(gyroAvailable()).toBe(false);
    media = { "(pointer: coarse)": true };
    vi.stubGlobal("DeviceOrientationEvent", undefined);
    // `in window` sigue siendo cierto con el valor undefined: se quita del todo.
    delete (window as unknown as Record<string, unknown>).DeviceOrientationEvent;
    expect(gyroAvailable()).toBe(false);
  });

  it("iOS: pide permiso; Android (sin requestPermission): concedido sin preguntar", async () => {
    await expect(requestGyroPermission()).resolves.toBe("granted");
    const ask = vi.fn(async () => "denied");
    vi.stubGlobal("DeviceOrientationEvent", { requestPermission: ask });
    await expect(requestGyroPermission()).resolves.toBe("denied");
    ask.mockRejectedValueOnce(new Error("sin gesto"));
    await expect(requestGyroPermission()).resolves.toBe("denied");
    ask.mockResolvedValueOnce("granted");
    await expect(requestGyroPermission()).resolves.toBe("granted");
  });
});

describe("botón «Mover con el móvil»", () => {
  it("aparece en táctil con el 3D montado; al pulsar escucha el sensor y se apaga con otro toque", async () => {
    mount();
    const button = await screen.findByRole("button", { name: labels.gyro });
    expect(button.getAttribute("aria-pressed")).toBe("false");
    expect(screen.getByRole("button", { name: labels.motion })).toBeTruthy();
    expect(handle.enableGyro).not.toHaveBeenCalled();

    fireEvent.click(button);
    await waitFor(() => expect(button.getAttribute("aria-pressed")).toBe("true"));
    expect(handle.enableGyro).toHaveBeenCalledTimes(1);

    fireEvent.click(button);
    expect(handle.disableGyro).toHaveBeenCalledTimes(1);
    expect(button.getAttribute("aria-pressed")).toBe("false");
  });

  it("iOS: el permiso se pide 0 veces antes de pulsar y 1 en el mismo clic; denegado, aviso", async () => {
    const ask = vi.fn(async () => "denied");
    vi.stubGlobal("DeviceOrientationEvent", { requestPermission: ask });
    mount();
    const button = await screen.findByRole("button", { name: labels.gyro });
    expect(ask).not.toHaveBeenCalled();
    fireEvent.click(button);
    expect(ask).toHaveBeenCalledTimes(1); // síncrono, dentro del gesto
    expect(await screen.findByText(labels.gyroDenied)).toBeTruthy();
    expect(handle.enableGyro).not.toHaveBeenCalled();
  });

  it("sin lecturas: aviso y el botón sin pulsar", async () => {
    handle.enableGyro.mockImplementation(async () => false);
    mount();
    const button = await screen.findByRole("button", { name: labels.gyro });
    fireEvent.click(button);
    expect(await screen.findByText(labels.gyroNoData)).toBeTruthy();
    expect(button.getAttribute("aria-pressed")).toBe("false");
  });

  it("con ratón no aparece", async () => {
    media = {};
    mount();
    await act(async () => {});
    await waitFor(() => expect(document.querySelector("[data-sala3d-canvas]")).toBeTruthy());
    expect(screen.queryByRole("button", { name: labels.gyro })).toBeNull();
  });

  it("fuera de HTTPS no aparece (fuera de desarrollo)", async () => {
    vi.stubGlobal("isSecureContext", false);
    mount();
    await waitFor(() => expect(document.querySelector("[data-sala3d-canvas]")).toBeTruthy());
    expect(screen.queryByRole("button", { name: labels.gyro })).toBeNull();
  });

  it("con movimiento reducido no se monta nada, tampoco el botón", async () => {
    media["(prefers-reduced-motion: reduce)"] = true;
    mount();
    await act(async () => {});
    expect(document.querySelector("[data-sala3d-canvas]")).toBeNull();
    expect(screen.queryByRole("button", { name: labels.gyro })).toBeNull();
  });

  it("no guarda nada en el navegador", async () => {
    const set = vi.spyOn(Storage.prototype, "setItem");
    mount();
    fireEvent.click(await screen.findByRole("button", { name: labels.gyro }));
    await waitFor(() => expect(handle.enableGyro).toHaveBeenCalled());
    expect(set).not.toHaveBeenCalled();
    set.mockRestore();
  });
});

describe("la inclinación no sale del navegador", () => {
  it("ni registros, ni Sentry, ni analítica, ni almacenamiento, ni red en el código del 3D", async () => {
    const { readFileSync, readdirSync } = await import("node:fs");
    const dir = "src/components/media/sala/three-d";
    for (const f of readdirSync(dir)) {
      const src = readFileSync(`${dir}/${f}`, "utf8");
      expect(src, f).not.toMatch(/console\.|@sentry|Sentry\.|addBreadcrumb|localStorage|sessionStorage|sendBeacon|\bfetch\(|track(Event)?\(|@vercel\/analytics/);
    }
  });
});
