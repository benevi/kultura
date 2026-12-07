import { getTranslations } from "next-intl/server";
import { legalFooterLinks } from "@/lib/legal/footer-links";
import { renderDataAttribution } from "./DataAttribution";

/** Envoltorio de las páginas de la entrada: el contenido crece y el pie legal queda abajo. */
export const AUTH_PAGE = "flex min-h-dvh flex-col bg-surface-base";

/** Enlace del pie: zona táctil de 44 px y foco visible también en colores forzados. */
const LINK =
  "inline-flex min-h-11 items-center rounded-2xl px-2 font-body text-meta text-text-secondary underline-offset-4 " +
  "transition-colors hover:text-text-primary hover:underline " +
  "focus-visible:[outline-style:solid] focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-focus-ring";

/**
 * Pie legal corto de la entrada (A24, En0h): login, contraseña nueva y
 * bienvenida no tenían pie, y el aviso legal tiene que estar a mano en todas
 * las páginas (LSSI art. 10). Mismos enlaces y en el mismo orden que los demás
 * pies (WCAG 3.2.6). Con `attribution`, la atribución de los catálogos, que
 * exigen TMDB, RAWG y los demás donde se ven sus portadas o datos (la
 * bienvenida enseña títulos para puntuar).
 *
 * Enlaces `<a>` con el idioma delante, como el pie de la landing (REN-9): no
 * hace falta el `Link` de cliente para ir a una página estática.
 *
 * Función async y no componente, como `renderDataAttribution`: la renderizan
 * las páginas (Server Components) y la pasan junto a su parte de cliente.
 */
export async function renderAuthFooter({ locale, attribution = false }: { locale: string; attribution?: boolean }) {
  const t = await getTranslations("legal");
  return (
    <footer className="bg-surface-base pb-6 pt-2">
      <nav aria-label={t("nav.label")} className="flex justify-center px-4">
        <ul className="flex flex-wrap items-center justify-center">
          {legalFooterLinks(t).map((l) => (
            <li key={l.key}>
              <a href={`/${locale}${l.href}`} className={LINK}>
                {l.text}
              </a>
            </li>
          ))}
        </ul>
      </nav>
      {attribution && (await renderDataAttribution("page-grid pt-1 text-center"))}
    </footer>
  );
}
