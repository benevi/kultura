// ============================================================
// KULTURA — Portada «Sala»: los títulos en coreano o japonés llevan su `lang`
// (WCAG 3.1.2), para que el lector de pantalla no los lea con la voz de la página.
// ============================================================

import { render } from "@testing-library/react";
import { describe, it, expect } from "vitest";
import { LandingDaySala } from "@/components/landing/LandingDaySala";
import type { LandingMedia } from "@/lib/landing/media";

const media = (position: number, title: string, format = "tv"): LandingMedia => ({
  slot: "step",
  position,
  format,
  type: format,
  externalId: String(position),
  title,
  year: 2023,
  rating: null,
  image: `/landing/day-${position}.jpg`,
  depth: `/landing/day-${position}_d.jpg`,
  width: 640,
  height: 360,
  threshold: 0.4,
  focus: [0.5, 0.5],
  layered: false,
  accent: "#223344",
});

describe("LandingDaySala: `lang` en el pie de cada obra", () => {
  it("marca el hangul y el kana; deja sin marcar lo latino", () => {
    const { container } = render(
      <LandingDaySala
        day={[media(0, "오징어 게임"), media(1, "葬送のフリーレン"), media(2, "Hades")]}
        copy={{ title: "Un día", lines: ["a", "b", "c"] }}
        typeLabel={{ tv: "Serie" }}
      />
    );
    const caps = [...container.querySelectorAll(".kl-day-cap")];
    expect(caps[0].querySelector('[lang="ko"]')!.textContent).toBe("오징어 게임");
    expect(caps[1].querySelector('[lang="ja"]')!.textContent).toBe("葬送のフリーレン");
    expect(caps[2].querySelector("[lang]")).toBeNull();
    expect(caps[2].textContent).toContain("Hades");
  });
});
