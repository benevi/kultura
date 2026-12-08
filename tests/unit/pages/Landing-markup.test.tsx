// ============================================================
// KULTURA — Portada: HTML de la página (caracterización, fase 8.5 En5a).
//
// Fija lo que pinta hoy la portada (`/es` y `/en`) en el servidor para que
// `SALA_ENTRADA` sin `1` la deje EXACTAMENTE igual. La instantánea se sacó
// antes de tocar la landing: si cambia, algo de «Sala» se ha colado. La isla
// WebGL, la fuente y la atribución son dobles (sus pruebas van aparte).
// ============================================================

import { describe, it, expect, vi, afterEach } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import type { ReactElement } from "react";
import es from "../../../messages/es.json";
import en from "../../../messages/en.json";

const { intl } = vi.hoisted(() => ({ intl: { locale: "es" as "es" | "en" } }));

function lookup(messages: Record<string, unknown>, ns: string, key: string): unknown {
  return [ns, ...key.split(".")].reduce<unknown>(
    (acc, k) => (acc && typeof acc === "object" ? (acc as Record<string, unknown>)[k] : undefined),
    messages
  );
}

vi.mock("next-intl/server", () => ({
  getLocale: vi.fn(async () => intl.locale),
  setRequestLocale: vi.fn(),
  getTranslations: vi.fn(async (arg: string | { locale: string; namespace: string }) => {
    const ns = typeof arg === "string" ? arg : arg.namespace;
    const loc = typeof arg === "string" ? intl.locale : arg.locale;
    const messages = (loc === "en" ? en : es) as unknown as Record<string, unknown>;
    const t = (key: string, vars?: Record<string, string | number>) => {
      const raw = lookup(messages, ns, key);
      if (typeof raw !== "string") return `${ns}.${key}`;
      return raw.replace(/\{(\w+)\}/g, (_, v: string) => String(vars?.[v] ?? `{${v}}`));
    };
    t.raw = (key: string) => lookup(messages, ns, key);
    return t;
  }),
}));
vi.mock("@/lib/env.server", () => ({
  env: new Proxy({}, { get: (_t, prop) => (prop === "DEMO_USER_EMAIL" ? "demo@example.com" : undefined) }),
}));
// Sin imágenes de la semana: todo sale del respaldo fijo (estable).
vi.mock("@/lib/landing/media", () => ({ getLandingMedia: vi.fn(async () => []) }));
vi.mock("@/app/fonts", () => ({ kulturaDisplay: { variable: "font-landing" } }));
vi.mock("@/components/legal/DataAttribution", () => ({
  renderDataAttribution: async (...args: unknown[]) => <p data-stub="attr" data-args={JSON.stringify(args)} />,
}));
vi.mock("@/components/landing/LandingMotion", () => ({ LandingMotion: () => <canvas data-stub="motion" /> }));
vi.mock("@/components/layout/sala/SalaChromeAssets", () => ({ SalaChromeAssets: () => <i data-stub="sala-assets" /> }));

import HomePage from "@/app/[locale]/page";

async function markup(locale: "es" | "en") {
  intl.locale = locale;
  // El año del pie cambia: se fija.
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-08T12:00:00Z"));
  return renderToStaticMarkup((await HomePage({ params: Promise.resolve({ locale }) })) as ReactElement);
}

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

describe.each([undefined, "0", "prueba"])("portada con SALA_ENTRADA=%s: la de hoy", (flag) => {
  it.each(["es", "en"] as const)("%s", async (locale) => {
    const today = await markup(locale);
    if (flag === undefined) {
      expect(today).not.toMatch(/sala-/);
      expect(today).toMatchSnapshot(`portada-${locale}`);
      return;
    }
    // Con 0 o prueba, byte a byte la de sin bandera (una sola instantánea por idioma).
    vi.stubEnv("SALA_ENTRADA", flag);
    expect(await markup(locale)).toBe(today);
  });
});
