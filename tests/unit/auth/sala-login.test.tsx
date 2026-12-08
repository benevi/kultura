/**
 * Fase 8.5 En1: la entrada en «Sala» (`SalaLoginPage`, bandera SALA_ENTRADA).
 * Misma lógica que `LoginPage` (`useAuthFlow`, cubierta en `login-flows`):
 * aquí, que la piel nueva conserva lo que se decidió para la de hoy.
 */
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { createFakeAuth } from "./fake-auth";

const h = vi.hoisted(() => ({
  fake: null as unknown as ReturnType<typeof import("./fake-auth").createFakeAuth>,
  replace: vi.fn(),
  hard: vi.fn(),
  params: new URLSearchParams(),
}));

vi.mock("@/lib/supabase/client", () => ({ createClient: () => h.fake.client }));
vi.mock("@/lib/utils/hard-navigate", () => ({ hardNavigate: h.hard }));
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

import { SalaLoginPage } from "@/components/auth/sala/SalaLoginPage";

function type(label: string, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
}
function submit() {
  fireEvent.click(document.querySelector('button[type="submit"]')!);
}

beforeEach(() => {
  h.fake = createFakeAuth();
  h.replace.mockReset();
  h.hard.mockReset();
  h.params = new URLSearchParams();
});

describe("SalaLoginPage — estructura", () => {
  it.each([
    ["", "loginTitle", "signIn"],
    ["mode=register", "registerTitle", "createAccount"],
    ["mode=reset", "resetTitle", "sendResetLink"],
  ])("modo «%s»: un h1 visible por modo y su botón de envío", (query, title, submitText) => {
    h.params = new URLSearchParams(query);
    render(<SalaLoginPage locale="es" />);
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(title);
    expect(document.querySelector('button[type="submit"]')).toHaveTextContent(submitText);
  });

  it("los campos son de «Sala», obligatorios, sin placeholder y con su autocompletado", () => {
    render(<SalaLoginPage locale="es" />);
    const email = screen.getByLabelText("email");
    expect(email).toHaveAttribute("type", "email");
    expect(email).toHaveAttribute("autocomplete", "email");
    expect(email).toBeRequired();
    expect(email).not.toHaveAttribute("placeholder");
    const password = screen.getByLabelText("password");
    expect(password).toHaveAttribute("autocomplete", "current-password");
    expect(screen.getByRole("button", { name: "showPasswordLabel" })).toHaveAttribute("aria-pressed", "false");
  });

  it("Q12: sin personaje; al crear cuenta, la casilla obligatoria y la primera capa (A23)", () => {
    h.params = new URLSearchParams("mode=register");
    render(<SalaLoginPage locale="es" />);
    expect(screen.queryByText(/chooseCharacter/)).not.toBeInTheDocument();
    const terms = screen.getByRole("checkbox");
    expect(terms).toBeRequired();
    expect(screen.getByLabelText("password")).toHaveAttribute("autocomplete", "new-password");
    expect(screen.getByText("passwordHint")).toBeInTheDocument();
    expect(document.querySelector("[data-first-layer]")).toBeInTheDocument();
    // Los enlaces de la casilla abren otra pestaña y lo dicen.
    for (const link of screen.getAllByRole("link").filter((a) => a.getAttribute("target") === "_blank")) {
      expect(link).toHaveTextContent("newTab");
      expect(link).toHaveAttribute("rel", "noopener");
    }
  });

  it("sin casilla marcada no crea la cuenta y lleva el foco a la casilla", async () => {
    h.params = new URLSearchParams("mode=register");
    render(<SalaLoginPage locale="es" />);
    type("email", "new@example.com");
    type("password", "password123");
    submit();
    await waitFor(() => expect(screen.getByRole("checkbox")).toHaveFocus());
    expect(screen.getByRole("checkbox")).toHaveAttribute("aria-invalid", "true");
    expect(h.fake.auth.signUp).not.toHaveBeenCalled();
  });

  it("recuperar no enseña Google ni la contraseña", () => {
    h.params = new URLSearchParams("mode=reset");
    render(<SalaLoginPage locale="es" />);
    expect(screen.queryByRole("button", { name: /continueWithGoogle/ })).not.toBeInTheDocument();
    expect(screen.queryByLabelText("password")).not.toBeInTheDocument();
  });

  it("al cambiar de modo el foco va al título y el correo escrito se queda (2.4.3, 3.3.7)", () => {
    const { rerender } = render(<SalaLoginPage locale="es" />);
    // Al cargar, el foco no se mueve.
    expect(screen.getByRole("heading", { level: 1 })).not.toHaveFocus();
    type("email", "user@example.com");
    h.params = new URLSearchParams("mode=reset");
    rerender(<SalaLoginPage locale="es" />);
    const heading = screen.getByRole("heading", { level: 1 });
    expect(heading).toHaveTextContent("resetTitle");
    expect(heading).toHaveFocus();
    expect(screen.getByLabelText("email")).toHaveValue("user@example.com");
  });

  it("cambiar de modo es un enlace de verdad (ROJO-10)", () => {
    render(<SalaLoginPage locale="es" />);
    expect(screen.getByRole("link", { name: "signUpAction" })).toHaveAttribute("href");
    expect(screen.getByRole("link", { name: "forgotPassword" })).toHaveAttribute("href");
  });
});

describe("SalaLoginPage — envío y errores", () => {
  it("el botón carga sin perder el foco y lo anuncia (A16)", async () => {
    h.fake.addAccount("user@example.com", "password123");
    render(<SalaLoginPage locale="es" />);
    type("email", "user@example.com");
    type("password", "password123");
    const button = document.querySelector<HTMLButtonElement>('button[type="submit"]')!;
    button.focus();
    submit();
    await waitFor(() => expect(button).toHaveAttribute("aria-busy", "true"));
    expect(button).not.toBeDisabled();
    expect(button).toHaveFocus();
    expect(screen.getAllByRole("status").some((s) => s.textContent === "loading")).toBe(true);
  });

  it("un correo no válido marca el campo, sin llamar a Supabase", async () => {
    render(<SalaLoginPage locale="es" />);
    type("email", "notanemail");
    type("password", "password123");
    submit();
    await waitFor(() => expect(screen.getByLabelText("email")).toHaveAttribute("aria-invalid", "true"));
    expect(h.fake.auth.signInWithPassword).not.toHaveBeenCalled();
  });

  it("«Email not confirmed»: aviso de error con la acción de reenviar, que lleva a «Revisa tu correo»", async () => {
    h.fake.addAccount("pending@example.com", "password123", { confirmed: false });
    render(<SalaLoginPage locale="es" />);
    type("email", "pending@example.com");
    type("password", "password123");
    submit();
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("emailNotConfirmed");
    // La acción va fuera del anuncio.
    expect(alert).not.toHaveTextContent("resendConfirmation");
    fireEvent.click(screen.getByRole("button", { name: "resendConfirmation" }));
    await waitFor(() => expect(h.fake.auth.resend).toHaveBeenCalled());
    const heading = await screen.findByRole("heading", { level: 1, name: "checkEmail" });
    await waitFor(() => expect(heading).toHaveFocus());
    // A16: durante la cuenta atrás, el reenvío no se puede pulsar pero conserva el foco.
    const resend = screen.getByRole("button", { name: /resend/ });
    expect(resend).toHaveAttribute("aria-disabled", "true");
    expect(resend).not.toBeDisabled();
  });
});

describe("SalaLoginPage — Google", () => {
  const realUA = window.navigator.userAgent;
  function setUA(ua: string) {
    Object.defineProperty(window.navigator, "userAgent", { value: ua, configurable: true });
  }
  afterEach(() => setUA(realUA));

  it("lleva su nota (En0a) y en un navegador normal entra con Google", async () => {
    setUA("Mozilla/5.0 (Macintosh) AppleWebKit Safari/605");
    render(<SalaLoginPage locale="es" />);
    const google = screen.getByRole("button", { name: /continueWithGoogle/ });
    expect(screen.getByText("googleCreatesAccount")).toHaveAttribute("id", google.getAttribute("aria-describedby")!);
    expect(google).not.toHaveAttribute("aria-disabled");
    fireEvent.click(google);
    await waitFor(() => expect(h.fake.auth.signInWithOAuth).toHaveBeenCalled());
  });

  it("A38: en un navegador integrado no inicia nada y lleva al aviso con las salidas", async () => {
    setUA("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit Instagram 300.0");
    render(<SalaLoginPage locale="es" />);
    await screen.findByText("inAppTitle");
    const google = screen.getByRole("button", { name: /continueWithGoogle/ });
    expect(google).toHaveAttribute("aria-disabled", "true");
    expect(screen.getByText("inAppGoogleNote")).toHaveAttribute("id", google.getAttribute("aria-describedby")!);
    expect(screen.getByRole("button", { name: "inAppCopy" })).toBeInTheDocument();
    expect(screen.getByRole("note", { name: "inAppTitle" })).toHaveAttribute("id", "inapp-note");
    fireEvent.click(google);
    expect(h.fake.auth.signInWithOAuth).not.toHaveBeenCalled();
    expect(document.getElementById("inapp-note")).toHaveFocus();
  });
});
