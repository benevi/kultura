"use client";

import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";

/**
 * A23 (En0h): primera capa de la información del art. 13 RGPD junto a la
 * casilla de alta, en el registro por correo y en la bienvenida (alta con
 * Google); la segunda capa es /privacy. El enlace abre otra pestaña para no
 * perder lo escrito, como los de la casilla.
 */
export function PrivacyFirstLayer() {
  const t = useTranslations("auth");
  return (
    <p data-first-layer className="px-1 font-body text-meta leading-5 text-text-secondary">
      {t.rich("privacyFirstLayer", {
        privacy: (chunks) => (
          <Link
            href="/privacy"
            target="_blank"
            rel="noopener"
            className="font-bold text-text-primary underline underline-offset-4 hover:text-accent-pink focus-visible:[outline-style:solid] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
          >
            {chunks}
            <span className="sr-only"> {t("newTab")}</span>
          </Link>
        ),
      })}
    </p>
  );
}
