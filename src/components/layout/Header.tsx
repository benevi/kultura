import { getLocale, getTranslations } from "next-intl/server";
import { KButton } from "@/components/ui/KButton";
import { Logo } from "@/components/layout/Logo";
import { salaMarcaForAll } from "@/lib/flags/sala";
import { SalaPublicHeader } from "@/components/layout/sala/SalaPublicHeader";

/**
 * Cabecera pública (landing, rankings, perfil y legales).
 *
 * - Opaca y de 56 px, el mismo patrón que `AuthHeader`. Antes era
 *   `bg-surface/80`, una clase que Tailwind no generaba (DIS-1): el contenido
 *   pasaba por detrás desenfocado.
 * - Cabe en 320 px (WCAG 1.4.10 y 1.4.12, ACC-5/MOV-12): logotipo de 24 px
 *   (solo el símbolo por debajo de 360 px) y botones compactos por debajo de
 *   `sm`; "Entrar" es corto y cabe sin versión reducida (antes "Iniciar
 *   sesión" se acortaba a "Entra"). El
 *   wordmark no se parte (`Logo` lleva `whitespace-nowrap`).
 * - Enlaces `<a>` del servidor y no el `Link` de next-intl (REN-9): el `Link`
 *   es un componente cliente que también usa la cabecera con sesión, y cada
 *   página que lo pinta hereda en su JS los trozos de esa cabecera (Supabase
 *   incluido). Un `<a>` no carga nada.
 */
export async function Header({ locale }: { locale?: string } = {}) {
  const lang = locale ?? (await getLocale());
  // Fase 8.5 M2: «Sala» solo con `SALA_MARCA=1` (sin leer cookies: hay públicas estáticas).
  const t = await getTranslations({ locale: lang, namespace: "auth" });
  if (salaMarcaForAll()) return <SalaPublicHeader lang={lang} signIn={t("signIn")} signUp={t("createAccount")} />;
  const compact = "h-9 px-2 min-[360px]:px-3 text-xs sm:h-10 sm:px-4 sm:text-sm";

  return (
    <header className="sticky top-0 z-50 bg-surface-default border-b border-surface-border">
      <div className="page-grid flex h-14 justify-between items-center gap-2">
        {/* Por debajo de 360 px, solo el símbolo: con «Crear cuenta» y el
            espaciado de texto de 1.4.12 el logotipo completo no cabe. */}
        <a href={`/${lang}`} className="flex shrink-0 items-center" aria-label="Kultura">
          <Logo size={24} className="[&_[data-wordmark]]:hidden min-[360px]:[&_[data-wordmark]]:inline" />
        </a>
        <nav className="flex items-center gap-1.5 sm:gap-2">
          <KButton variant="secondary" size="md" className={compact} asChild>
            <a href={`/${lang}/login?mode=login`}>
              {t("signIn")}
            </a>
          </KButton>
          <KButton variant="primary" size="md" className={compact} asChild>
            <a href={`/${lang}/login?mode=register`}>{t("createAccount")}</a>
          </KButton>
        </nav>
      </div>
    </header>
  );
}
