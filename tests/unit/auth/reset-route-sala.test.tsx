/**
 * Fase 8.5 En2: /reset-password elige la piel con SALA_ENTRADA. Apagada, la
 * página de hoy (sin leer las imágenes de la landing); encendida, el armazón
 * de «Sala» con la contraseña nueva en «Sala».
 */
import { render, screen } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import type { ReactNode } from "react";
import es from "../../../messages/es.json";

const h = vi.hoisted(() => ({ sala: false, media: vi.fn(async () => [] as unknown[]) }));

vi.mock("next-intl/server", () => ({
  getTranslations: async (arg: string | { namespace: string }) => {
    const ns = typeof arg === "string" ? arg : arg.namespace;
    return (key: string) => (es as unknown as Record<string, Record<string, string>>)[ns][key];
  },
}));
vi.mock("@/lib/flags/sala", () => ({ salaEntradaEnabled: async () => h.sala }));
vi.mock("@/lib/landing/media", () => ({ getLandingMedia: h.media }));
vi.mock("@/components/legal/AuthFooter", () => ({
  AUTH_PAGE: "auth-page",
  renderAuthFooter: async () => <footer data-testid="auth-footer" />,
}));
vi.mock("@/app/[locale]/reset-password/ResetPasswordForm", () => ({ ResetPasswordForm: () => <div data-testid="reset-hoy" /> }));
vi.mock("@/components/auth/sala/SalaResetPasswordForm", () => ({ SalaResetPasswordForm: () => <div data-testid="reset-sala" /> }));
vi.mock("@/components/auth/sala/SalaAuthShell", () => ({
  SalaAuthShell: ({ backLabel, children }: { backLabel: string; children: ReactNode }) => (
    <div data-testid="sala-shell" data-back={backLabel}>
      {children}
    </div>
  ),
  SalaAuthImage: () => null,
}));

import ResetPasswordRoute from "@/app/[locale]/reset-password/page";

async function renderRoute() {
  render(await ResetPasswordRoute({ params: Promise.resolve({ locale: "es" }) }));
}

beforeEach(() => {
  h.sala = false;
  h.media.mockClear();
});

describe("/reset-password con SALA_ENTRADA", () => {
  it("apagada: la página de hoy con su pie, sin leer las imágenes de la landing", async () => {
    await renderRoute();
    expect(screen.getByTestId("reset-hoy")).toBeInTheDocument();
    expect(screen.getByTestId("auth-footer")).toBeInTheDocument();
    expect(screen.queryByTestId("sala-shell")).not.toBeInTheDocument();
    expect(h.media).not.toHaveBeenCalled();
  });

  it("encendida: «Sala» dentro del armazón de la entrada", async () => {
    h.sala = true;
    await renderRoute();
    expect(screen.getByTestId("sala-shell")).toHaveAttribute("data-back", es.auth.backHome);
    expect(screen.getByTestId("reset-sala")).toBeInTheDocument();
    expect(screen.queryByTestId("reset-hoy")).not.toBeInTheDocument();
  });
});
