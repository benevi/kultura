import type { ReactNode } from "react";
import { SalaLogo } from "@/components/sala/SalaLogo";
import { cn } from "@/lib/utils/index";
import { CLASES as SALA_LINK, TEXTO_SUELTO } from "@/components/sala/sala-link-classes";

/**
 * Piezas de los pies de «Sala» (fase 8.5 M3, bandera `SALA_MARCA`), comunes al
 * de la app (`AppFooter`, con el `Link` de next-intl) y al público (`Footer`,
 * con `<a>` del servidor, REN-9). Sin hooks ni 'use client'.
 *
 * - Un paso de tono (`panel`) lo separa del contenido, sin línea (biblia §1).
 * - El logo D1 en el gris secundario: firma, no protagonista.
 * - Los enlaces, sueltos de «Sala» (48 px, subrayados) en el gris secundario.
 */
export const SALA_FOOTER = "mt-16 bg-sala-panel text-sala-ink-secondary font-sala-text";

/** Clases de un enlace del pie: un `SalaLink` suelto, en gris. El texto va en `<SalaFooterText>`. */
export const SALA_FOOTER_LINK = cn(SALA_LINK.standalone, "px-2 text-sala-ink-secondary");

export function SalaFooterText({ children }: { children: ReactNode }) {
  return <span className={TEXTO_SUELTO}>{children}</span>;
}

export function SalaFooterLogo() {
  return <SalaLogo height={20} className="h-5 w-auto text-sala-ink-secondary" />;
}
