/**
 * Fase 8.5 En2: instantánea de «Elige una contraseña nueva» de hoy, la que se
 * ve con SALA_ENTRADA apagada. Sacar la lógica a `useResetPassword` no puede
 * cambiarle ni una clase. Estados: comprobando, formulario, enlace que no
 * sirve y cuenta demo.
 */
import { render, screen, fireEvent } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { createFakeAuth } from "./fake-auth";

const h = vi.hoisted(() => ({
  fake: null as unknown as ReturnType<typeof import("./fake-auth").createFakeAuth>,
}));

vi.mock("@/lib/supabase/client", () => ({ createClient: () => h.fake.client }));
vi.mock("next-intl", async () => {
  const m = await import("./fake-auth");
  return { useTranslations: () => m.fakeT };
});
vi.mock("@/i18n/navigation", async () => {
  const m = await import("./fake-auth");
  return { Link: m.FakeLink };
});
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn(), refresh: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

import { ResetPasswordForm } from "@/app/[locale]/reset-password/ResetPasswordForm";

beforeEach(() => {
  h.fake = createFakeAuth();
  h.fake.addAccount("user@example.com", "old-password");
});

describe("ResetPasswordForm de hoy (SALA_ENTRADA apagada)", () => {
  it("comprobando el enlace", () => {
    const { container } = render(<ResetPasswordForm locale="es" />);
    expect(container.innerHTML).toMatchSnapshot();
  });

  it("formulario", async () => {
    h.fake.openSessionFor("user@example.com");
    const { container } = render(<ResetPasswordForm locale="es" />);
    await screen.findByLabelText("newPassword");
    expect(container.innerHTML).toMatchSnapshot();
  });

  it("enlace que no sirve", async () => {
    const { container } = render(<ResetPasswordForm locale="es" />);
    await screen.findByText("resetLinkInvalid");
    expect(container.innerHTML).toMatchSnapshot();
  });

  it("cuenta demo", async () => {
    h.fake.addAccount("demo@example.com", "x", { app_metadata: { demo: true } });
    h.fake.openSessionFor("demo@example.com", "SIGNED_IN");
    const { container } = render(<ResetPasswordForm locale="es" />);
    await screen.findByText("demoNoPassword");
    expect(container.innerHTML).toMatchSnapshot();
  });

  it("pide el código (Q10)", async () => {
    h.fake.requireReauthentication(true);
    h.fake.openSessionFor("user@example.com", "SIGNED_IN");
    const { container } = render(<ResetPasswordForm locale="es" />);
    await screen.findByLabelText("newPassword");
    fireEvent.change(screen.getByLabelText("newPassword"), { target: { value: "new-password-1" } });
    fireEvent.change(screen.getByLabelText("repeatPassword"), { target: { value: "new-password-1" } });
    fireEvent.click(screen.getByRole("button", { name: "savePassword" }));
    await screen.findByLabelText("reauthCode");
    expect(container.innerHTML).toMatchSnapshot();
  });

  it("hecho", async () => {
    h.fake.openSessionFor("user@example.com");
    const { container } = render(<ResetPasswordForm locale="es" />);
    await screen.findByLabelText("newPassword");
    fireEvent.change(screen.getByLabelText("newPassword"), { target: { value: "new-password-1" } });
    fireEvent.change(screen.getByLabelText("repeatPassword"), { target: { value: "new-password-1" } });
    fireEvent.click(screen.getByRole("button", { name: "savePassword" }));
    await screen.findByText("passwordUpdated");
    expect(container.innerHTML).toMatchSnapshot();
  });
});
