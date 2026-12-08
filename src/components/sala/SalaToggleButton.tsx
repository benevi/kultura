"use client";

import type { ReactNode } from "react";
import { cn } from "@/lib/utils/index";
import { SalaButton } from "./SalaButton";
import { SalaCheckIcon } from "./SalaCheckIcon";

export interface SalaToggleButtonProps {
  pressed: boolean;
  onClick: () => void;
  children: ReactNode;
  /**
   * Icono de adorno delante del texto (el de un formato). Encendido, la marca
   * va detrás; sin icono, la marca ocupa su sitio.
   */
  icon?: ReactNode;
  className?: string;
}

/**
 * Un botón que se enciende o se apaga (fase 8.5, D1 y En3): `SalaButton` con
 * `aria-pressed`. Encendido es el primario y lleva la marca `SalaCheckIcon`:
 * lo dice la forma, no solo el color (WCAG 1.4.1). Los formatos de Descubrir
 * y los de la bienvenida.
 */
export function SalaToggleButton({ pressed, onClick, children, icon, className }: SalaToggleButtonProps) {
  return (
    <SalaButton
      variant={pressed ? "primary" : "secondary"}
      aria-pressed={pressed}
      onClick={onClick}
      icon={icon ?? (pressed ? <SalaCheckIcon /> : undefined)}
      className={cn("px-4", className)}
    >
      {icon && pressed ? (
        <>
          {children}
          <SalaCheckIcon className="ml-2 inline-block align-[-0.125em]" />
        </>
      ) : (
        children
      )}
    </SalaButton>
  );
}
