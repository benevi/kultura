/**
 * Fase 8.5 En1: instantánea del login de hoy, el que se ve con SALA_ENTRADA
 * apagada. La entrada en «Sala» no puede cambiarle ni una clase.
 */
import { render } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { createFakeAuth } from "./fake-auth";

const h = vi.hoisted(() => ({
  fake: null as unknown as ReturnType<typeof import("./fake-auth").createFakeAuth>,
  params: new URLSearchParams(),
}));

vi.mock("@/lib/supabase/client", () => ({ createClient: () => h.fake.client }));
vi.mock("@/lib/utils/hard-navigate", () => ({ hardNavigate: vi.fn() }));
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
  useSearchParams: () => h.params,
}));

import { LoginPage } from "@/app/[locale]/login/LoginPage";

beforeEach(() => {
  h.fake = createFakeAuth();
});

describe("LoginPage de hoy (SALA_ENTRADA apagada)", () => {
  it.each(["login", "register", "reset"])("modo %s: el marcado no cambia", (mode) => {
    h.params = new URLSearchParams(mode === "login" ? "" : `mode=${mode}`);
    const { container } = render(<LoginPage locale="es" />);
    expect(container.innerHTML).toMatchSnapshot();
  });
});
