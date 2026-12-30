// D-12 — los `utm_*` con los que llega la visita viajan hasta el alta, desde
// cualquier enlace al login y sin cookies ni almacenamiento.
import { describe, it, expect, vi, beforeEach } from "vitest";
import { fireEvent, render } from "@testing-library/react";
import { CampaignLinks, campaignOf, loginWithCampaign } from "@/components/layout/CampaignLinks";

const ORIGIN = window.location.origin;
const visit = (path: string) => window.history.replaceState(null, "", path);

describe("campaignOf / loginWithCampaign", () => {
  it("sin utm_source no hay campaña", () => {
    expect(campaignOf("?utm_campaign=x")).toEqual([]);
    expect(campaignOf("?utm_source=reddit&utm_campaign=x&otro=1")).toEqual([
      ["utm_source", "reddit"],
      ["utm_campaign", "x"],
    ]);
  });

  it("solo el login de este sitio, y sin pisar una campaña que ya lleve", () => {
    const c: Array<[string, string]> = [["utm_source", "reddit"]];
    expect(loginWithCampaign(`${ORIGIN}/es/login?mode=register&next=%2Fes%2Fmedia%2Fmovie%2F1`, ORIGIN, c)).toBe(
      `${ORIGIN}/es/login?mode=register&next=%2Fes%2Fmedia%2Fmovie%2F1&utm_source=reddit`
    );
    expect(loginWithCampaign(`${ORIGIN}/es/media/movie/1`, ORIGIN, c)).toBeNull();
    expect(loginWithCampaign("https://otro.example/es/login", ORIGIN, c)).toBeNull();
    expect(loginWithCampaign(`${ORIGIN}/es/login?utm_source=x`, ORIGIN, c)).toBeNull();
    expect(loginWithCampaign(`${ORIGIN}/es/login`, ORIGIN, [])).toBeNull();
  });
});

describe("CampaignLinks", () => {
  beforeEach(() => visit("/es"));

  function page() {
    const navigate = vi.fn((e: React.MouseEvent) => e.preventDefault());
    const r = render(
      <>
        <a href="/es/login?mode=register" onClick={navigate}>
          <span>Crear cuenta</span>
        </a>
        <a href="/es/best" onClick={navigate}>Lo mejor</a>
        <CampaignLinks />
      </>
    );
    // jsdom no navega: se corta al final para que no lo intente.
    r.container.addEventListener("click", (e) => e.preventDefault());
    return { ...r, navigate };
  }

  it("al pulsar «Crear cuenta», el enlace lleva la campaña y navega el navegador", () => {
    visit("/es?utm_source=reddit&utm_medium=post");
    const { getByText, navigate } = page();
    const link = getByText("Crear cuenta").closest("a")!;
    fireEvent.pointerDown(getByText("Crear cuenta"));
    expect(link.getAttribute("href")).toBe(`${ORIGIN}/es/login?mode=register&utm_source=reddit&utm_medium=post`);
    fireEvent.click(getByText("Crear cuenta"));
    // El manejador del `Link` (que iría a su `href` sin campaña) no se entera.
    expect(navigate).not.toHaveBeenCalled();
  });

  it("sigue sabiendo la campaña tras cambiar de página sin recargar", () => {
    visit("/es/media/movie/1?utm_source=reddit");
    const { getByText } = page();
    visit("/es/media/movie/2");
    fireEvent.click(getByText("Crear cuenta"));
    expect(getByText("Crear cuenta").closest("a")!.href).toContain("utm_source=reddit");
  });

  it("sin campaña, o en otros enlaces, no toca nada", () => {
    const { getByText, navigate } = page();
    fireEvent.click(getByText("Crear cuenta"));
    expect(getByText("Crear cuenta").closest("a")!.getAttribute("href")).toBe("/es/login?mode=register");
    fireEvent.click(getByText("Lo mejor"));
    expect(navigate).toHaveBeenCalledTimes(2);
    expect(window.localStorage.length + window.sessionStorage.length).toBe(0);
  });
});
