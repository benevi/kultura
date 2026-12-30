/**
 * Fase 8.5 En1: la ruta /login elige la piel con SALA_ENTRADA. Apagada, la
 * página de hoy sin un cambio (y sin leer las imágenes de la landing);
 * encendida, `SalaAuthShell` con la imagen de la semana y su pie.
 */
import { render, screen } from "@testing-library/react";
import { renderToReadableStream } from "react-dom/server.edge";
import { describe, it, expect, vi, beforeEach } from "vitest";
import type { ReactNode } from "react";
import es from "../../../messages/es.json";

const h = vi.hoisted(() => ({
  sala: false,
  media: vi.fn(async () => [] as unknown[]),
}));

vi.mock("next-intl/server", () => ({
  getLocale: () => Promise.resolve("es"),
  getTranslations: async (arg: string | { namespace: string }) => {
    const ns = typeof arg === "string" ? arg : arg.namespace;
    const messages = es as unknown as Record<string, Record<string, string>>;
    return (key: string) => messages[ns][key];
  },
}));
vi.mock("@/lib/flags/sala", () => ({ salaEntradaEnabled: async () => h.sala }));
vi.mock("@/lib/landing/media", () => ({ getLandingMedia: h.media }));
vi.mock("@/components/legal/AuthFooter", () => ({
  AUTH_PAGE: "auth-page",
  renderAuthFooter: async () => <footer data-testid="auth-footer" />,
}));
vi.mock("@/app/[locale]/login/LoginPage", () => ({ LoginPage: () => <div data-testid="login-hoy" /> }));
vi.mock("@/components/auth/sala/SalaLoginPage", () => ({ SalaLoginPage: () => <div data-testid="login-sala" /> }));
vi.mock("@/components/auth/sala/SalaAuthShell", () => ({
  SalaAuthShell: ({ image, backLabel, children }: { image: ReactNode; backLabel: string; children: ReactNode }) => (
    <div data-testid="sala-shell" data-back={backLabel}>
      {children}
      {image}
    </div>
  ),
  SalaAuthImage: ({ src, caption }: { src: string; caption: string }) => <figure data-testid="imagen" data-src={src} data-caption={caption} />,
}));

import LoginRoute from "@/app/[locale]/login/page";

async function renderRoute() {
  render(await LoginRoute({ params: Promise.resolve({ locale: "es" }) }));
}

/** HTML del servidor con el `<Suspense>` ya resuelto (la imagen es un componente async). */
async function serverHtml() {
  const stream = await renderToReadableStream(await LoginRoute({ params: Promise.resolve({ locale: "es" }) }));
  await stream.allReady;
  return new Response(stream).text();
}

beforeEach(() => {
  h.sala = false;
  h.media.mockClear();
});

describe("/login con SALA_ENTRADA", () => {
  it("apagada: la página de hoy, con su pie legal, y sin leer las imágenes de la landing", async () => {
    await renderRoute();
    expect(screen.getByTestId("login-hoy")).toBeInTheDocument();
    expect(screen.getByTestId("auth-footer")).toBeInTheDocument();
    expect(screen.queryByTestId("sala-shell")).not.toBeInTheDocument();
    expect(h.media).not.toHaveBeenCalled();
  });

  it("encendida: «Sala» con la imagen de respaldo y su pie «título · formato · año»", async () => {
    h.sala = true;
    await renderRoute();
    expect(screen.getByTestId("login-sala")).toBeInTheDocument();
    expect(screen.queryByTestId("login-hoy")).not.toBeInTheDocument();
    expect(screen.getByTestId("sala-shell")).toHaveAttribute("data-back", es.auth.backHome);
    const html = await serverHtml();
    expect(html).toContain('data-src="/landing/fallback/hero-0.jpg"');
    expect(html).toContain(`data-caption="Dexter: Resurrección · ${es.media.tv} · 2025"`);
  });

  it("encendida: la imagen de la semana si la hay; sin año ni formato conocido, solo el título", async () => {
    h.sala = true;
    h.media.mockResolvedValueOnce([
      { slot: "hero", position: 0, type: "podcast", title: "Algo", year: null, image: "https://x/landing/a.jpg", focus: [0.5, 0.5] },
    ]);
    const html = await serverHtml();
    expect(html).toContain('data-src="https://x/landing/a.jpg"');
    expect(html).toContain('data-caption="Algo"');
  });
});
