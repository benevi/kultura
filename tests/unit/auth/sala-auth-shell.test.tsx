/**
 * Fase 8.5 En1: el armazón de la entrada en «Sala».
 */
import { render, screen } from "@testing-library/react";
import { describe, it, expect, vi } from "vitest";
import es from "../../../messages/es.json";

vi.mock("next-intl/server", () => ({
  getTranslations: async (ns: string) => {
    const messages = es as unknown as Record<string, unknown>;
    return (key: string) => key.split(".").reduce<unknown>((o, k) => (o as Record<string, unknown>)[k], messages[ns]);
  },
}));
vi.mock("@/components/legal/DataAttribution", () => ({
  renderDataAttribution: async () => <p data-testid="atribucion" />,
}));
vi.mock("@/components/layout/sala/SalaChromeAssets", () => ({ SalaChromeAssets: () => null }));

import { SalaAuthImage, SalaAuthShell } from "@/components/auth/sala/SalaAuthShell";

const FIGURE = { src: "/landing/fallback/hero-0.jpg", focus: [0.508, 0.6] as [number, number], caption: "Dexter · Serie · 2025" };

describe("SalaAuthShell", () => {
  it("oscuro, con un solo main (#main), el logo enlazado a la portada y el pie legal", async () => {
    render(await SalaAuthShell({ locale: "es", backLabel: "Volver", children: <p>hijo</p> }));
    const root = document.querySelector("[data-sala-entrada]")!;
    expect(root).toHaveAttribute("data-theme", "dark");
    expect(screen.getAllByRole("main")).toHaveLength(1);
    expect(screen.getByRole("main")).toHaveAttribute("id", "main");
    expect(screen.getByRole("main")).toHaveTextContent("hijo");
    expect(screen.getByRole("link", { name: "Volver" })).toHaveAttribute("href", "/es");
    for (const path of ["/es/privacy", "/es/terms", "/es/legal", "/es/accessibility", "/es/help"]) {
      expect(document.querySelector(`footer a[href="${path}"]`)).toBeInTheDocument();
    }
    expect(screen.getByTestId("atribucion").closest("footer")).toBeInTheDocument();
    expect(document.querySelector("aside")).not.toBeInTheDocument();
  });

  it("con imagen: después del formulario en el DOM, solo en escritorio (el móvil no la descarga), sin alt y con su pie", async () => {
    render(
      await SalaAuthShell({ locale: "es", backLabel: "Volver", image: <SalaAuthImage {...FIGURE} />, children: <p>hijo</p> })
    );
    const aside = document.querySelector("aside")!;
    expect(aside.className).toMatch(/(^| )hidden( |$)/);
    expect(aside.className).toContain("lg:flex");
    expect(aside.className).toContain("lg:col-start-1");
    // Se lee al final aunque se vea a la izquierda.
    expect(screen.getByRole("main").compareDocumentPosition(aside) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(aside).toHaveAttribute("aria-labelledby", aside.querySelector("figcaption")!.id);
    const source = aside.querySelector("source")!;
    expect(source).toHaveAttribute("media", "(min-width: 1024px)");
    expect(source).toHaveAttribute("srcset", FIGURE.src);
    const img = aside.querySelector("img")!;
    expect(img).toHaveAttribute("alt", "");
    expect(img).toHaveAttribute("fetchpriority", "high");
    expect(img.getAttribute("src")).toMatch(/^data:image\/gif/);
    expect(img.style.objectPosition).toBe("51% 60%");
    expect(aside.querySelector("figcaption")).toHaveTextContent(FIGURE.caption);
  });
});
