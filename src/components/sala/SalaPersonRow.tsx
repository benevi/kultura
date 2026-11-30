import * as React from "react";
import { cn } from "@/lib/utils/index";
import { Avatar } from "@/components/ui/Avatar";
import { SalaLink } from "./SalaLink";

/**
 * Fila de una persona en «Sala» (fase 8.5 AM1): lo que comparten los miembros
 * de una lista (`SalaListMembers`) y Amigos (`SalaFriends`).
 *
 * - Es un `li`: va dentro de un `ul role="list"` con `aria-labelledby` de su
 *   `h2`, que pone quien la usa.
 * - El avatar es decorativo (`aria-hidden`): el nombre ya dice quién es, y así
 *   el lector no lee las iniciales delante de cada nombre. Tampoco es enlace:
 *   el único enlace de la fila es el @nombre, que lleva a su perfil.
 * - `note`: una palabra tras el nombre («Propietario»), en tinta secundaria.
 * - `actions`: los botones, a la derecha; en móvil bajan a una segunda línea
 *   a todo el ancho para que el nombre no se parta.
 * - `children`: lo que va debajo, a todo el ancho (un aviso de error).
 *
 * Ningún texto sale de aquí.
 */
export interface SalaPersonRowPerson {
  username: string;
  avatarInitials: string;
  avatarColor?: string;
}

export interface SalaPersonRowProps extends React.LiHTMLAttributes<HTMLLIElement> {
  person: SalaPersonRowPerson;
  note?: React.ReactNode;
  actions?: React.ReactNode;
}

export function SalaPersonRow({ person, note, actions, children, className, ...rest }: SalaPersonRowProps) {
  return (
    <li
      {...rest}
      className={cn(
        "flex min-h-sala-target flex-wrap items-center gap-x-3 gap-y-2 bg-sala-panel px-4 py-3",
        className
      )}
    >
      <span aria-hidden="true" className="shrink-0">
        <Avatar initials={person.avatarInitials} color={person.avatarColor} size="sm" />
      </span>
      <p className="min-w-0 flex-1 basis-40 sala-type-text [overflow-wrap:anywhere]">
        <SalaLink href={`/profile/${person.username}`} className="font-semibold">
          @{person.username}
        </SalaLink>
        {note ? (
          <>
            {" "}
            <span className="sala-type-small text-sala-ink-secondary">{note}</span>
          </>
        ) : null}
      </p>
      {actions ? <div className="flex w-full flex-wrap gap-2 sm:w-auto">{actions}</div> : null}
      {children}
    </li>
  );
}
