import { Suspense } from "react";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { AUTH_PAGE, renderAuthFooter } from "@/components/legal/AuthFooter";
import { SalaAuthShell } from "@/components/auth/sala/SalaAuthShell";
import { EntradaImage } from "@/components/auth/sala/EntradaImage";
import { SalaResetPasswordForm } from "@/components/auth/sala/SalaResetPasswordForm";
import { salaEntradaEnabled } from "@/lib/flags/sala";
import { ResetPasswordForm } from "./ResetPasswordForm";

interface ResetPasswordRouteProps {
  params: Promise<{ locale: string }>;
}

export async function generateMetadata({ params }: ResetPasswordRouteProps): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "auth" });
  return {
    title: t("resetMetaTitle"),
    robots: { index: false, follow: false },
    alternates: { canonical: `/${locale}/reset-password` },
  };
}

/**
 * `/[locale]/reset-password` — elegir una contraseña nueva (R1).
 *
 * Llegan aquí el enlace de recuperación del correo (vía `/api/auth/callback`,
 * que ya deja la sesión abierta) y "Cambiar contraseña" de Ajustes. Fuera de
 * `(app)` a propósito: ese layout exige perfil y pinta la navegación, y esta
 * pantalla tiene que funcionar con cualquier sesión válida.
 */
export default async function ResetPasswordRoute({ params }: ResetPasswordRouteProps) {
  const { locale } = await params;

  // En2 (fase 8.5): en «Sala» detrás de SALA_ENTRADA, con el mismo armazón
  // que /login. Apagada, la página de hoy sin un cambio.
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
          <SalaResetPasswordForm locale={locale} />
        </Suspense>
      </SalaAuthShell>
    );
  }

  return (
    <div className={AUTH_PAGE}>
      <Suspense>
        <ResetPasswordForm locale={locale} />
      </Suspense>
      {/* A24: pie legal (LSSI art. 10). */}
      {await renderAuthFooter({ locale })}
    </div>
  );
}
