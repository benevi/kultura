/**
 * Recuperación completa con Supabase simulado (aceptación 2 de F-01):
 * enlace del correo → pantalla de contraseña nueva → entrar con la nueva.
 */
import { render, screen, fireEvent, waitFor, cleanup, act } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";
import { createFakeAuth } from "./fake-auth";

const h = vi.hoisted(() => ({
  fake: null as unknown as ReturnType<typeof import("./fake-auth").createFakeAuth>,
  replace: vi.fn(),
  hard: vi.fn(),
  params: new URLSearchParams(),
}));

vi.mock("@/lib/supabase/client", () => ({ createClient: () => h.fake.client }));
vi.mock("@/lib/utils/hard-navigate", () => ({ hardNavigate: h.hard }));
// El servidor canjea el token del correo: en el simulado, abre la sesión.
vi.mock("@/lib/supabase/server", () => ({
  createClient: () => ({
    auth: {
      verifyOtp: async ({ token_hash }: { token_hash: string }) => {
        if (token_hash !== "valid-token") return { error: { message: "x", code: "otp_expired" } };
        h.fake.openSessionFor("user@example.com", "SIGNED_IN");
        return { error: null };
      },
      exchangeCodeForSession: async () => ({ error: { message: "x" } }),
    },
  }),
}));
vi.mock("next-intl", async () => {
  const m = await import("./fake-auth");
  return { useTranslations: () => m.fakeT };
});
vi.mock("@/i18n/navigation", async () => {
  const m = await import("./fake-auth");
  return { Link: m.FakeLink };
});
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: h.replace, push: vi.fn(), refresh: vi.fn() }),
  useSearchParams: () => h.params,
}));

import { GET as callback } from "@/app/api/auth/callback/route";
import { ResetPasswordForm } from "@/app/[locale]/reset-password/ResetPasswordForm";
import { LoginPage } from "@/app/[locale]/login/LoginPage";
import { SalaResetPasswordForm } from "@/components/auth/sala/SalaResetPasswordForm";

function typeIn(label: string, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
}

beforeEach(() => {
  h.fake = createFakeAuth();
  h.fake.addAccount("user@example.com", "old-password");
  h.replace.mockReset();
  h.params = new URLSearchParams();
});

describe("recuperar la contraseña de principio a fin", () => {
  it("enlace → contraseña nueva → entrar con la nueva funciona y con la vieja no", async () => {
    // 1. El enlace del correo pasa por el callback y deja la sesión abierta.
    const res = await callback(
      new NextRequest("https://k.test/api/auth/callback?token_hash=valid-token&type=recovery&next=%2Fes%2Fhome")
    );
    expect(res.headers.get("location")).toBe("https://k.test/es/reset-password");
    expect(h.fake.session).not.toBeNull();

    // 2. Pantalla de contraseña nueva.
    render(<ResetPasswordForm locale="es" />);
    await screen.findByLabelText("newPassword");
    typeIn("newPassword", "new-password-1");
    typeIn("repeatPassword", "new-password-1");
    fireEvent.click(screen.getByRole("button", { name: "savePassword" }));
    expect(await screen.findByText("passwordUpdated")).toBeInTheDocument();
    expect(h.fake.auth.updateUser).toHaveBeenCalledWith({ password: "new-password-1" });
    expect(h.fake.auth.signOut).toHaveBeenCalledWith({ scope: "others" });

    fireEvent.click(screen.getByRole("button", { name: "continue" }));
    expect(h.replace).toHaveBeenCalledWith("/es/home");

    // 3. Cerrar sesión y entrar con la nueva.
    cleanup();
    h.fake.clearSession();
    h.replace.mockReset();
    render(<LoginPage locale="es" />);

    typeIn("email", "user@example.com");
    typeIn("password", "old-password");
    fireEvent.click(document.querySelector('button[type="submit"]')!);
    expect(await screen.findByText("invalidCredentials")).toBeInTheDocument();

    typeIn("password", "new-password-1");
    fireEvent.click(document.querySelector('button[type="submit"]')!);
    // A11: entra y pasa por el callback, que decide si antes toca la bienvenida.
    await waitFor(() => expect(h.hard).toHaveBeenCalledWith(expect.stringContaining("/api/auth/callback?next=%2Fes%2Fhome&flow=login")));
  });
});

// La de hoy y la de «Sala» (En2) comparten la lógica (`useResetPassword`):
// los mismos casos para las dos pieles.
describe.each([
  ["de hoy", ResetPasswordForm, false],
  ["en «Sala»", SalaResetPasswordForm, true],
] as const)("pantalla de contraseña nueva %s", (_piel, ResetPasswordForm, sala) => {
  it("sin sesión → el enlace no sirve y se ofrece pedir otro", async () => {
    render(<ResetPasswordForm locale="es" />);
    expect(await screen.findByText("resetLinkInvalid")).toBeInTheDocument();
    // A39: no es una alarma y el foco va al título. Hoy, en la región de
    // estado; en «Sala», como descripción del título que recibe el foco.
    if (!sala) expect(screen.getByText("resetLinkInvalid")).toHaveAttribute("role", "status");
    expect(screen.queryByRole("alert")).toBeNull();
    const heading = screen.getByRole("heading", { level: 1 });
    expect(heading).toHaveTextContent("resetLinkInvalidTitle");
    await waitFor(() => expect(heading).toHaveFocus());
    if (sala) expect(heading).toHaveAccessibleDescription("resetLinkInvalid");
    expect(screen.getByRole("link", { name: "requestNewLink" })).toHaveAttribute(
      "href",
      "/login?mode=reset"
    );
  });

  it("la sesión que llega después (PASSWORD_RECOVERY) activa el formulario", async () => {
    render(<ResetPasswordForm locale="es" />);
    await screen.findByText("resetLinkInvalid");
    act(() => h.fake.openSessionFor("user@example.com", "PASSWORD_RECOVERY"));
    expect(await screen.findByLabelText("newPassword")).toBeInTheDocument();
  });

  it("valida longitud y que coincidan, con el foco en el campo", async () => {
    h.fake.openSessionFor("user@example.com");
    render(<ResetPasswordForm locale="es" />);
    await screen.findByLabelText("newPassword");

    typeIn("newPassword", "short");
    fireEvent.click(screen.getByRole("button", { name: "savePassword" }));
    expect(await screen.findByText("passwordTooShort")).toBeInTheDocument();
    expect(document.activeElement).toBe(screen.getByLabelText("newPassword"));

    typeIn("newPassword", "long-enough-1");
    typeIn("repeatPassword", "long-enough-2");
    fireEvent.click(screen.getByRole("button", { name: "savePassword" }));
    expect(await screen.findByText("passwordMismatch")).toBeInTheDocument();
    expect(document.activeElement).toBe(screen.getByLabelText("repeatPassword"));
    expect(h.fake.auth.updateUser).not.toHaveBeenCalled();
  });

  it("si no se pueden cerrar las otras sesiones, no se promete (A38)", async () => {
    h.fake.openSessionFor("user@example.com");
    render(<ResetPasswordForm locale="es" />);
    await screen.findByLabelText("newPassword");
    h.fake.auth.signOut.mockResolvedValueOnce({ error: { message: "network" } } as never);
    typeIn("newPassword", "new-password-1");
    typeIn("repeatPassword", "new-password-1");
    fireEvent.click(screen.getByRole("button", { name: "savePassword" }));
    expect(await screen.findByText("passwordUpdatedOthersOpen")).toBeInTheDocument();
    expect(screen.queryByText("passwordUpdated")).not.toBeInTheDocument();
  });

  it("si la sesión caduca al guardar, «el enlace no sirve» con el foco en el título", async () => {
    h.fake.openSessionFor("user@example.com");
    render(<ResetPasswordForm locale="es" />);
    await screen.findByLabelText("newPassword");
    h.fake.auth.updateUser.mockResolvedValueOnce({ data: {}, error: { message: "x", code: "session_expired" } } as never);
    typeIn("newPassword", "new-password-1");
    typeIn("repeatPassword", "new-password-1");
    fireEvent.click(screen.getByRole("button", { name: "savePassword" }));
    const heading = await screen.findByRole("heading", { level: 1, name: "resetLinkInvalidTitle" });
    await waitFor(() => expect(heading).toHaveFocus());
    expect(screen.queryByLabelText("newPassword")).not.toBeInTheDocument();
  });

  it("la misma contraseña de antes se explica", async () => {
    h.fake.openSessionFor("user@example.com");
    render(<ResetPasswordForm locale="es" />);
    await screen.findByLabelText("newPassword");
    typeIn("newPassword", "old-password");
    typeIn("repeatPassword", "old-password");
    fireEvent.click(screen.getByRole("button", { name: "savePassword" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("samePassword");
  });

  it("desde Ajustes vuelve a Ajustes", async () => {
    h.fake.openSessionFor("user@example.com", "SIGNED_IN");
    h.params = new URLSearchParams("next=%2Fen%2Fsettings");
    render(<ResetPasswordForm locale="en" />);
    await screen.findByLabelText("newPassword");
    typeIn("newPassword", "new-password-1");
    typeIn("repeatPassword", "new-password-1");
    fireEvent.click(screen.getByRole("button", { name: "savePassword" }));
    fireEvent.click(await screen.findByRole("button", { name: "continue" }));
    expect(h.replace).toHaveBeenCalledWith("/en/settings");
  });

  it("A8: la casilla de cerrar las otras sesiones viene marcada; desmarcada, no se cierran y se dice", async () => {
    h.fake.openSessionFor("user@example.com");
    render(<ResetPasswordForm locale="es" />);
    const box = await screen.findByRole("checkbox", { name: /signOutOthers/ });
    expect(box).toBeChecked();
    expect(box).toHaveAccessibleDescription("signOutOthersHint");
    fireEvent.click(box);
    typeIn("newPassword", "new-password-1");
    typeIn("repeatPassword", "new-password-1");
    fireEvent.click(screen.getByRole("button", { name: "savePassword" }));
    expect(await screen.findByText("passwordUpdatedKeptOthers")).toBeInTheDocument();
    expect(h.fake.auth.signOut).not.toHaveBeenCalled();
  });

  it("Q10: sin el ajuste (o con sesión reciente) no se pide código", async () => {
    h.fake.openSessionFor("user@example.com");
    render(<ResetPasswordForm locale="es" />);
    await screen.findByLabelText("newPassword");
    typeIn("newPassword", "new-password-1");
    typeIn("repeatPassword", "new-password-1");
    fireEvent.click(screen.getByRole("button", { name: "savePassword" }));
    expect(await screen.findByText("passwordUpdated")).toBeInTheDocument();
    expect(h.fake.auth.reauthenticate).not.toHaveBeenCalled();
    expect(screen.queryByLabelText("reauthCode")).not.toBeInTheDocument();
  });

  it("Q10: con «Secure password change» pide el código del correo y guarda con él", async () => {
    h.fake.requireReauthentication(true);
    h.fake.openSessionFor("user@example.com", "SIGNED_IN");
    render(<ResetPasswordForm locale="es" />);
    await screen.findByLabelText("newPassword");
    typeIn("newPassword", "new-password-1");
    typeIn("repeatPassword", "new-password-1");
    fireEvent.click(screen.getByRole("button", { name: "savePassword" }));

    // Se manda el código y el foco va a su campo, que lee la explicación.
    const codeField = await screen.findByLabelText("reauthCode");
    expect(h.fake.auth.reauthenticate).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(codeField).toHaveFocus());
    expect(codeField).toHaveAccessibleDescription(/reauthIntro:user@example.com/);
    expect(codeField).toHaveAttribute("autocomplete", "one-time-code");
    expect(screen.queryByRole("alert")).toBeNull();

    // Vacío: se pide sin llamar a Supabase.
    h.fake.auth.updateUser.mockClear();
    fireEvent.click(screen.getByRole("button", { name: "savePassword" }));
    expect(await screen.findByText("codeRequired")).toBeInTheDocument();
    expect(h.fake.auth.updateUser).not.toHaveBeenCalled();

    // Erróneo: error en el campo y el foco en él.
    fireEvent.change(codeField, { target: { value: "000000" } });
    fireEvent.click(screen.getByRole("button", { name: "savePassword" }));
    expect(await screen.findByText("reauthCodeInvalid")).toBeInTheDocument();
    expect(codeField).toHaveFocus();
    expect(codeField).toHaveAttribute("aria-invalid", "true");

    // Bueno: guarda con el código y cierra las demás sesiones.
    fireEvent.change(codeField, { target: { value: " 123456 " } });
    fireEvent.click(screen.getByRole("button", { name: "savePassword" }));
    expect(await screen.findByText("passwordUpdated")).toBeInTheDocument();
    expect(h.fake.auth.updateUser).toHaveBeenLastCalledWith({ password: "new-password-1", nonce: "123456" });
    expect(h.fake.auth.signOut).toHaveBeenCalledWith({ scope: "others" });
    expect(h.fake.auth.reauthenticate).toHaveBeenCalledTimes(1);
  });

  it("Q10: «Enviar otro código» lo vuelve a pedir y lo dice", async () => {
    h.fake.requireReauthentication(true);
    h.fake.openSessionFor("user@example.com", "SIGNED_IN");
    render(<ResetPasswordForm locale="es" />);
    await screen.findByLabelText("newPassword");
    typeIn("newPassword", "new-password-1");
    typeIn("repeatPassword", "new-password-1");
    fireEvent.click(screen.getByRole("button", { name: "savePassword" }));
    await screen.findByLabelText("reauthCode");
    // Un código erróneo y después «Enviar otro código»: el error del campo se va.
    fireEvent.change(screen.getByLabelText("reauthCode"), { target: { value: "000000" } });
    fireEvent.click(screen.getByRole("button", { name: "savePassword" }));
    await screen.findByText("reauthCodeInvalid");
    fireEvent.click(screen.getByRole("button", { name: "reauthResend" }));
    expect(await screen.findByText("reauthResent")).toHaveAttribute("role", "status");
    expect(screen.queryByText("reauthCodeInvalid")).not.toBeInTheDocument();
    expect(h.fake.auth.reauthenticate).toHaveBeenCalledTimes(2);
  });

  it("Q10: si no se puede mandar el código, se explica y no aparece el campo", async () => {
    h.fake.requireReauthentication(true);
    h.fake.openSessionFor("user@example.com", "SIGNED_IN");
    h.fake.auth.reauthenticate.mockResolvedValueOnce({
      data: {},
      error: { message: "Email rate limit exceeded", code: "over_email_send_rate_limit" },
    } as never);
    render(<ResetPasswordForm locale="es" />);
    await screen.findByLabelText("newPassword");
    typeIn("newPassword", "new-password-1");
    typeIn("repeatPassword", "new-password-1");
    fireEvent.click(screen.getByRole("button", { name: "savePassword" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("emailRateLimit");
    expect(screen.queryByLabelText("reauthCode")).not.toBeInTheDocument();
  });

  it("la cuenta demo no puede cambiarla", async () => {
    h.fake.addAccount("demo@example.com", "x", { app_metadata: { demo: true } });
    h.fake.openSessionFor("demo@example.com", "SIGNED_IN");
    render(<ResetPasswordForm locale="es" />);
    expect(await screen.findByText("demoNoPassword")).toBeInTheDocument();
    expect(screen.queryByLabelText("newPassword")).not.toBeInTheDocument();
    if (sala) {
      const heading = screen.getByRole("heading", { level: 1, name: "demoNoPasswordTitle" });
      await waitFor(() => expect(heading).toHaveFocus());
      expect(heading).toHaveAccessibleDescription("demoNoPassword");
      expect(screen.getByRole("link", { name: "createAccount" })).toHaveAttribute("href", "/login?mode=register");
    }
  });
});

describe("contraseña nueva en «Sala»: el final", () => {
  it("título «Contraseña cambiada» con el foco y el detalle como descripción", async () => {
    h.fake.openSessionFor("user@example.com");
    render(<SalaResetPasswordForm locale="es" />);
    await screen.findByLabelText("newPassword");
    typeIn("newPassword", "new-password-1");
    typeIn("repeatPassword", "new-password-1");
    fireEvent.click(screen.getByRole("button", { name: "savePassword" }));
    const heading = await screen.findByRole("heading", { level: 1, name: "passwordChangedTitle" });
    await waitFor(() => expect(heading).toHaveFocus());
    expect(heading).toHaveAccessibleDescription("passwordUpdated");
  });

  it("mientras comprueba el enlace, el título de siempre y una región de estado ya montada", () => {
    render(<SalaResetPasswordForm locale="es" />);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("newPasswordTitle");
    expect(screen.getByRole("status")).toHaveTextContent("checkingLink");
  });
});
