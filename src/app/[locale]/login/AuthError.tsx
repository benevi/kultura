import type { ReactNode } from "react";
import { cn } from "@/lib/utils/index";

interface AuthErrorProps {
  children: ReactNode;
  /** Un botón para resolverlo («Reenviar confirmación»), fuera del anuncio. */
  action?: ReactNode;
  className?: string;
}

/**
 * Error de la entrada (login, contraseña nueva y bienvenida) con el tono de
 * `SalaNotice` (En0e, A7): tinta sobre panel; el rojo va en el borde y en el
 * dibujo, nunca solo en el color ni en el texto. Antes, texto rojo sobre su
 * rojo al 10 %: pasaba por poco y axe no podía medirlo (fondo translúcido).
 *
 * `role="alert"` solo en el texto: el botón no se lee como parte del aviso. El
 * aviso nace con su texto, así que quien lo monta deja el foco donde estaba
 * (el botón que lo provocó) y no lo mueve aquí: se oiría dos veces.
 */
export function AuthError({ children, action, className }: AuthErrorProps) {
  return (
    <div
      data-auth-error
      className={cn(
        "flex items-start gap-3 rounded-2xl border-2 border-accent-danger bg-surface-elevated px-[18px] py-3 text-left font-body text-sm text-text-primary",
        className
      )}
    >
      {/* El aspa en un cuadrado del aviso de error de «Sala» (la app de hoy no
          importa `components/sala`): forma propia, el error no es solo color. */}
      <svg
        aria-hidden="true"
        viewBox="0 0 20 20"
        fill="none"
        stroke="currentColor"
        strokeWidth={2}
        strokeLinecap="square"
        className="mt-px h-5 w-5 shrink-0 text-accent-danger forced-colors:text-[color:CanvasText]"
      >
        <path d="M3 3h14v14H3zM7 7l6 6M13 7l-6 6" />
      </svg>
      <div className="min-w-0 flex-1 [overflow-wrap:anywhere]">
        <div role="alert">{children}</div>
        {action}
      </div>
    </div>
  );
}
