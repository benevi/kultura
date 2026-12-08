import { Suspense } from "react";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { AUTH_PAGE, renderAuthFooter } from "@/components/legal/AuthFooter";
import { SalaAuthShell } from "@/components/auth/sala/SalaAuthShell";
import { EntradaImage } from "@/components/auth/sala/EntradaImage";
import { salaEntradaEnabled } from "@/lib/flags/sala";
import { LoginPage } from "./LoginPage";
import { SalaLoginPage } from "@/components/auth/sala/SalaLoginPage";

interface LoginRouteProps {
  params: Promise<{ locale: string }>;
}

/**
 * Metadatos traducidos (TXT-5) y fuera del índice (SEO-6): el login no es una
 * página de aterrizaje. El canonical va sin `?mode=` ni `?next=` para que
 * todas las variantes cuenten como una.
 */
export async function generateMetadata({ params }: LoginRouteProps): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "auth" });
  const title = t("metaTitle");
  const description = t("metaDescription");
  const path = `/${locale}/login`;
  return {
    title,
    description,
    robots: { index: false, follow: true },
    alternates: {
      canonical: path,
      languages: { es: "/es/login", en: "/en/login" },
    },
    // Next sustituye (no fusiona) el `openGraph` del layout: se repiten
    // `siteName` y `type`.
    openGraph: {
      siteName: "KULTURA",
      type: "website",
      title,
      description,
      url: path,
      locale: locale === "en" ? "en_US" : "es_ES",
    },
  };
}

export default async function LoginRoute({ params }: LoginRouteProps) {
  const { locale } = await params;

  // En1 (fase 8.5): la entrada en «Sala», detrás de SALA_ENTRADA. Apagada, la
  // página de hoy sin un cambio.
  if (await salaEntradaEnabled()) {
    const t = await getTranslations("auth");
    return (
      <SalaAuthShell
        locale={locale}
        backLabel={t("backHome")}
        image={
          <Suspense fallback={null}>
            <EntradaImage />
          </Suspense>
        }
      >
        <Suspense>
          <SalaLoginPage locale={locale} />
        </Suspense>
      </SalaAuthShell>
    );
  }

  return (
    <div className={AUTH_PAGE}>
      <Suspense>
        <LoginPage locale={locale} />
      </Suspense>
      {/* A24: pie legal (LSSI art. 10). */}
      {await renderAuthFooter({ locale })}
    </div>
  );
}
