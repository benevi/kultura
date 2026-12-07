import { render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

// Render grande con consultas por rol: con la suite entera cargada se acerca
// a los 5 s por defecto sin que nada falle (ver vitest.config.ts).
vi.setConfig({ testTimeout: 15_000 });
import { createFakeAuth } from "../../auth/fake-auth";

// ---------------------------------------------------------------------------
// Mocks
// ---------------------------------------------------------------------------

const h = vi.hoisted(() => ({
  fake: null as unknown as ReturnType<typeof import("../../auth/fake-auth").createFakeAuth>,
  replace: vi.fn(),
  params: new URLSearchParams(),
  fetch: vi.fn(),
}));

vi.mock("@/lib/supabase/client", () => ({ createClient: () => h.fake.client }));

vi.mock("next-intl", async () => {
  const m = await import("../../auth/fake-auth");
  return { useTranslations: () => m.fakeT };
});

vi.mock("@/i18n/navigation", async () => {
  const m = await import("../../auth/fake-auth");
  return { Link: m.FakeLink };
});

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: h.replace, push: vi.fn(), refresh: vi.fn() }),
  useSearchParams: () => h.params,
}));

// ---------------------------------------------------------------------------
// Import after mocks
// ---------------------------------------------------------------------------

import { LoginPage } from "@/app/[locale]/login/LoginPage";
import { TERMS_VERSION } from "@/lib/account/identity";

function fillAndSubmit(email: string, password: string, { terms = true } = {}) {
  fireEvent.change(screen.getByLabelText("email"), { target: { value: email } });
  fireEvent.change(screen.getByLabelText("password"), { target: { value: password } });
  // SEG-7: casilla obligatoria de edad y términos.
  if (terms) fireEvent.click(screen.getByRole("checkbox"));
  fireEvent.click(document.querySelector('button[type="submit"]')!);
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe("LoginPage — modo register", () => {
  beforeEach(() => {
    h.fake = createFakeAuth();
    h.replace.mockReset();
    h.params = new URLSearchParams("mode=register");
    // El alta inmediata avisa al callback con `fetch` antes de redirigir
    // (y guarda el personaje con otro). Sin doble, la petición salía de verdad
    // a `localhost:3000` y la redirección llegaba cuando contestara la red:
    // a veces ya dentro de otro test (docs/tests-intermitentes.md).
    h.fetch.mockReset();
    h.fetch.mockImplementation(async () => new Response(null, { status: 204 }));
    vi.stubGlobal("fetch", h.fetch);
    window.localStorage.clear();
  });

  // Ningún test termina con un alta a medias: cada `signUp` que abrió sesión
  // acaba en una redirección, y se espera aquí para que no caiga en el test
  // siguiente aunque el test no la mire.
  afterEach(async () => {
    const altas = await Promise.all(h.fake.auth.signUp.mock.results.map((r) => r.value));
    const conSesion = altas.filter((r) => r?.data?.session).length;
    await waitFor(() => expect(h.replace).toHaveBeenCalledTimes(conSesion));
    vi.unstubAllGlobals();
  });

  // CRE-5: un solo campo de contraseña, con mostrar/ocultar.
  it("no pide confirmar la contraseña y permite mostrarla", () => {
    render(<LoginPage locale="es" />);
    expect(screen.queryByLabelText("confirmPassword")).not.toBeInTheDocument();
    const input = screen.getByLabelText("password");
    expect(input).toHaveAttribute("type", "password");
    fireEvent.click(screen.getByRole("button", { name: "showPasswordLabel" }));
    expect(input).toHaveAttribute("type", "text");
    // A17: el nombre cambia con lo que hará; sin `aria-pressed`, que lo contradiría.
    expect(screen.getByRole("button", { name: "hidePasswordLabel" })).not.toHaveAttribute("aria-pressed");
  });

  it("lleva línea de valor y enlaces a términos y privacidad en la casilla", () => {
    render(<LoginPage locale="es" />);
    expect(screen.getByText("valueLine")).toBeInTheDocument();
    // A39: abren otra pestaña y lo dicen.
    const terms = screen.getByRole("checkbox").closest("label") as HTMLElement;
    expect(within(terms).getByRole("link", { name: /^terms\s*newTab$/ })).toHaveAttribute("href", "/terms");
    expect(within(terms).getByRole("link", { name: /^privacy\s*newTab$/ })).toHaveAttribute("href", "/privacy");
  });

  // SEG-7: sin la casilla no hay alta, y el error lleva el foco a la casilla.
  it("no se puede registrar sin marcar la casilla de edad y términos", async () => {
    render(<LoginPage locale="es" />);
    fillAndSubmit("user@example.com", "password123", { terms: false });
    await waitFor(() => expect(screen.getByText("termsRequired")).toBeInTheDocument());
    const box = screen.getByRole("checkbox");
    expect(box).toHaveAttribute("aria-invalid", "true");
    // A39: el foco llega tras pintar el error (en el fotograma siguiente).
    await waitFor(() => expect(box).toHaveFocus());
    expect(h.fake.auth.signUp).not.toHaveBeenCalled();
  });

  it("marcar la casilla quita el error", async () => {
    render(<LoginPage locale="es" />);
    fillAndSubmit("user@example.com", "password123", { terms: false });
    await screen.findByText("termsRequired");
    fireEvent.click(screen.getByRole("checkbox"));
    expect(screen.queryByText("termsRequired")).not.toBeInTheDocument();
  });

  it("en el modo entrar no hay casilla", () => {
    h.params = new URLSearchParams();
    render(<LoginPage locale="es" />);
    expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
  });

  it("Google va antes que el formulario", () => {
    render(<LoginPage locale="es" />);
    const google = screen.getByRole("button", { name: /continueWithGoogle/ });
    const email = screen.getByLabelText("email");
    expect(google.compareDocumentPosition(email) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("no llama a signUp cuando el email es inválido", async () => {
    render(<LoginPage locale="es" />);
    fillAndSubmit("invalidemail", "password123");
    await waitFor(() => expect(screen.getByText("invalidEmail")).toBeInTheDocument());
    expect(h.fake.auth.signUp).not.toHaveBeenCalled();
  });

  // Regresión R2: `signUp` no pasaba `emailRedirectTo` y el enlace de
  // confirmación volvía a la Site URL sin canjear el código.
  it("llama a signUp con emailRedirectTo al callback y el idioma en los metadatos", async () => {
    render(<LoginPage locale="en" />);
    fillAndSubmit("user@example.com", "password123");
    await waitFor(() => {
      expect(h.fake.auth.signUp).toHaveBeenCalledWith({
        email: "user@example.com",
        password: "password123",
        options: {
          emailRedirectTo: `${window.location.origin}/api/auth/callback?next=%2Fen%2Fhome&link=signup`,
          // SEG-7: el disparador convierte esto en terms_accepted_at.
          // D-12: canal del alta (sin utm ni ref → direct).
          data: { locale: "en", terms_accepted: true, terms_version: TERMS_VERSION, attribution: { channel: "direct" } },
        },
      });
    });
    // El alta sigue hasta el onboarding: se espera SU redirección (12.4).
    await waitFor(() => expect(h.replace).toHaveBeenCalledWith("/en/welcome?next=%2Fen%2Fhome"));
    // El aviso al callback va por el doble, no por la red.
    expect(h.fetch).toHaveBeenCalledWith(
      expect.stringContaining("/api/auth/callback?next=%2Fen%2Fhome"),
      expect.objectContaining({ redirect: "manual" })
    );
  });

  // Q12: el personaje ya no se elige en el alta (va en la bienvenida).
  it("el alta no pide personaje y el ejemplo de correo va traducido", () => {
    render(<LoginPage locale="es" />);
    expect(screen.queryByRole("radiogroup")).not.toBeInTheDocument();
    expect(screen.queryAllByRole("radio")).toHaveLength(0);
    expect(screen.getByLabelText("email")).toHaveAttribute("placeholder", "emailPlaceholder");
  });

  // A35: una sesión real no se cierra antes del alta (si falla, sigue dentro);
  // la demo sí.
  it("con una cuenta real abierta, un alta que falla no la cierra", async () => {
    h.fake.addAccount("ana@example.com", "password123");
    h.fake.addAccount("user@example.com", "password123");
    h.fake.openSessionFor("ana@example.com", "SIGNED_IN");
    render(<LoginPage locale="es" />);
    fillAndSubmit("user@example.com", "password123");
    await waitFor(() => expect(h.fake.auth.signUp).toHaveBeenCalled());
    expect(h.fake.auth.signOut).not.toHaveBeenCalled();
    expect(h.fake.session?.user.email).toBe("ana@example.com");
  });

  it("con la demo abierta, la cierra antes de crear la cuenta", async () => {
    h.fake.addAccount("demo@example.com", "password123", { app_metadata: { demo: true } });
    h.fake.openSessionFor("demo@example.com", "SIGNED_IN");
    render(<LoginPage locale="es" />);
    fillAndSubmit("user@example.com", "password123");
    await waitFor(() => expect(h.fake.auth.signUp).toHaveBeenCalled());
    expect(h.fake.auth.signOut).toHaveBeenCalled();
    expect(h.fake.auth.signOut.mock.invocationCallOrder[0]).toBeLessThan(h.fake.auth.signUp.mock.invocationCallOrder[0]);
  });

  it("sin sesión tras el registro → 'Revisa tu correo' con el email y reenviar", async () => {
    h.fake.requireEmailConfirmation(true);
    render(<LoginPage locale="es" />);
    fillAndSubmit("user@example.com", "password123");

    await waitFor(() => expect(screen.getByText("checkEmail")).toBeInTheDocument());
    expect(screen.getByText("checkEmailBody:user@example.com")).toBeInTheDocument();
    expect(screen.getByText("checkSpam")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "resend" })).toHaveAttribute("aria-disabled", "true");
    expect(h.replace).not.toHaveBeenCalled();
  });

  // CRE-6: el alta inmediata pasa por el onboarding, que termina en el destino.
  it("con sesión tras el registro (confirmación desactivada) → onboarding con el destino", async () => {
    h.params = new URLSearchParams("mode=register&next=%2Fes%2Fu%2Fbenevi%2Fl%2F3");
    render(<LoginPage locale="es" />);
    fillAndSubmit("user@example.com", "password123");
    await waitFor(() =>
      expect(h.replace).toHaveBeenCalledWith("/es/welcome?next=%2Fes%2Fu%2Fbenevi%2Fl%2F3")
    );
  });

  // A23 (En0h): primera capa del art. 13 junto al alta, con la política en otra pestaña.
  it("enseña la primera capa de privacidad bajo el alta", () => {
    render(<LoginPage locale="es" />);
    const layer = document.querySelector("[data-first-layer]") as HTMLElement;
    expect(layer).toHaveTextContent("privacyFirstLayer");
    const link = within(layer).getByRole("link");
    expect(link).toHaveAttribute("href", "/privacy");
    expect(link).toHaveAttribute("target", "_blank");
    expect(link).toHaveTextContent("newTab");
    // Se lee antes del botón que crea la cuenta.
    const submit = screen.getByRole("button", { name: "createAccount" });
    expect(layer.compareDocumentPosition(submit) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  // Q9 (A10): no confirma que el correo tenga cuenta; ofrece las dos salidas.
  it("correo ya registrado → texto neutro con «Entrar» y «Recuperar la contraseña»", async () => {
    h.fake.addAccount("existing@example.com", "password123");
    render(<LoginPage locale="es" />);
    fillAndSubmit("existing@example.com", "password123");
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("signupEmailUnavailable");
    expect(screen.queryByText("userAlreadyExists")).not.toBeInTheDocument();
    const box = alert.closest("[data-auth-error]") as HTMLElement;
    expect(within(box).getByRole("link", { name: "signIn" })).toHaveAttribute("href", "/login");
    expect(within(box).getByRole("link", { name: "recoverPassword" })).toHaveAttribute("href", "/login?mode=reset");
  });
});
