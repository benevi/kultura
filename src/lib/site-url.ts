/** URL canónica pública, sin barra final. */
export function siteUrl(): string {
  return (process.env.NEXT_PUBLIC_SITE_URL ?? "https://kulturaapp.vercel.app").replace(/\/+$/, "");
}

/**
 * Imagen que se ve al compartir una página sin tarjeta propia: la del sitio
 * (`app/[locale]/opengraph-image.tsx`). Hay que ponerla a mano donde la página
 * define su `openGraph`: Next sustituye el del layout entero, imagen incluida.
 */
export function siteShareImage(locale: string) {
  return {
    url: `${siteUrl()}/${locale === "en" ? "en" : "es"}/opengraph-image/card`,
    width: 1200,
    height: 630,
    alt: "KULTURA",
  };
}
