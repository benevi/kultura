import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { isAppLocale } from "@/i18n/detect";
import { routing } from "@/i18n/routing";
import { salaMarcaForAll } from "@/lib/flags/sala";
import { Logo } from "@/components/layout/Logo";
import { SalaButtonAnchor, SalaPublicState, salaLabel, salaPrimaryClasses } from "@/components/layout/sala/SalaPublicState";
import { KButton } from "@/components/ui/KButton";
import { RetryButton } from "@/components/pwa/RetryButton";

// ============================================================
// KULTURA — /[locale]/offline (MOV-2, D-02)
//
// La única página que guarda el service worker (`public/sw.js`): la sirve
// cuando una navegación falla por falta de red. Por eso no lee la sesión, ni
// cookies, ni cabeceras, ni ningún proveedor: tiene que ser la misma para
// todo el mundo y poder servirse estática y cacheada (lista de rutas
// estáticas de F-22). Sin cabecera de la app: sus enlaces llevarían a páginas
// que sin red tampoco cargan.
// ============================================================

interface Props {
  params: Promise<{ locale: string }>;
}

function NoNetworkIcon({ className }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      width="56"
      height="56"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <path d="M2 8.8a15 15 0 0 1 4.2-2.6M9.9 5.1A15 15 0 0 1 22 8.8M5 12.4a10 10 0 0 1 3.6-2.2M15.5 10.4A10 10 0 0 1 19 12.4M8.5 16a5 5 0 0 1 7 0M12 20h.01M3 3l18 18" />
    </svg>
  );
}

/** Solo es/en: la página se genera en el build y sale del CDN (D-02, F-22). */
export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}
export const dynamicParams = false;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  if (!isAppLocale(locale)) return {};
  const t = await getTranslations({ locale, namespace: "pwa.offline" });
  return { title: t("metaTitle"), robots: { index: false, follow: false } };
}

export default async function OfflinePage({ params }: Props) {
  const { locale } = await params;
  if (!isAppLocale(locale)) notFound();
  // Sin esto next-intl leería el idioma de las cabeceras y la página dejaría
  // de ser estática.
  setRequestLocale(locale);
  const t = await getTranslations({ locale, namespace: "pwa.offline" });

  // Fase 8.5: con `SALA_MARCA=1`. Se decide en el build (la página es
  // estática); el worker precachea esta misma salida con sus hojas y fuentes.
  if (salaMarcaForAll()) {
    return (
      <SalaPublicState
        media={<NoNetworkIcon />}
        title={t("title")}
        description={
          <>
            <p>{t("body")}</p>
            <p className="sala-type-small">{t("safe")}</p>
          </>
        }
        actions={
          <>
            <RetryButton label={salaLabel(t("retry"))} homeHref={`/${locale}`} className={salaPrimaryClasses()} />
            <SalaButtonAnchor href={`/${locale}`} variant="secondary">
              {t("home")}
            </SalaButtonAnchor>
          </>
        }
      />
    );
  }

  return (
    <main
      id="main"
      tabIndex={-1}
      className="flex min-h-dvh flex-col items-center justify-center gap-6 bg-surface-base p-8 text-center"
    >
      <Logo size={32} />
      <NoNetworkIcon className="text-text-tertiary" />
      <h1 className="font-display text-2xl font-bold text-text-primary">{t("title")}</h1>
      <div className="max-w-sm space-y-3 text-text-secondary">
        <p>{t("body")}</p>
        <p className="text-sm text-text-tertiary">{t("safe")}</p>
      </div>
      <div className="flex flex-wrap items-center justify-center gap-3">
        <RetryButton label={t("retry")} homeHref={`/${locale}`} />
        <KButton asChild variant="secondary">
          <a href={`/${locale}`}>{t("home")}</a>
        </KButton>
      </div>
    </main>
  );
}
