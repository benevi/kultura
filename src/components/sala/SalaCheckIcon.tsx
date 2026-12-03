import { cn } from "@/lib/utils/index";

/**
 * Marca de «elegido» de «Sala»: lo dice la forma, no solo el color (WCAG
 * 1.4.1), junto a `aria-pressed` o `aria-current`. Es adorno (`aria-hidden`).
 * Sin `"use client"`: vale en servidor (el filtro del calendario) y en cliente
 * (Biblioteca, Descubrir).
 */
export function SalaCheckIcon({ className }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.5"
      strokeLinecap="square"
      className={cn("h-4 w-4 shrink-0", className)}
    >
      <path d="M4 10.5l4 4 8-9" />
    </svg>
  );
}
