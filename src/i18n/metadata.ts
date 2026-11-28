import type { Metadata, Viewport } from "next";
import { getTranslations } from "next-intl/server";
import { routing } from "./routing";
import type { AppLocale } from "./detect";
import { siteUrl } from "@/lib/site-url";
import { salaMarcaForAll } from "@/lib/flags/sala";
import { SALA_COLOR } from "@/lib/design/sala-tokens";

/**
 * Hex real de `--surface-base` (oklch(16% 0.015 280), VERIF-B). La barra del
 * sistema, la pantalla de arranque de la PWA y el manifest usan este valor:
 * no admiten OKLCH en todos los navegadores.
 */
export const SURFACE_BASE_HEX = "#0c0d14";

export const SITE_NAME = "KULTURA";

/** `og:locale` de cada idioma de la app. */
export const OG_LOCALE: Record<AppLocale, string> = { es: "es_ES", en: "en_US" };

export const SHELL_VIEWPORT: Viewport = {
  width: "device-width",
  initialScale: 1,
  // MOV-1: el contenido llega hasta los bordes en móviles con muesca; los
  // márgenes seguros los ponen `globals.css` (laterales) y la barra inferior.
  viewportFit: "cover",
  themeColor: SURFACE_BASE_HEX,
  colorScheme: "dark",
};

/** Fondo oscuro de «Sala» en hex (barra del sistema y arranque de la PWA, fase 8.5 M3). */
export const SALA_BACKGROUND_HEX = SALA_COLOR.dark.background;

/** Color de la barra del sistema y del arranque de la PWA: el de «Sala» solo con `SALA_MARCA=1`. */
export function shellBackgroundHex(): string {
  return salaMarcaForAll() ? SALA_BACKGROUND_HEX : SURFACE_BASE_HEX;
}

/**
 * Viewport del shell. Función y no constante para leer la bandera en cada
 * build o petición (`generateViewport`): con `SALA_MARCA=1`, `themeColor` es
 * el fondo de «Sala». Apagada, es `SHELL_VIEWPORT` tal cual.
 */
export function shellViewport(): Viewport {
  return salaMarcaForAll() ? { ...SHELL_VIEWPORT, themeColor: SALA_BACKGROUND_HEX } : SHELL_VIEWPORT;
}

/** Iconos de «Sala» (fase 8.5 M1, `public/brand/` y `public/icons/sala/`). */
export const SALA_ICONS: NonNullable<Metadata["icons"]> = {
  icon: [
    { url: "/brand/kultura-simbolo.svg", type: "image/svg+xml" },
    { url: "/brand/favicon.ico", sizes: "16x16 32x32" },
  ],
  apple: { url: "/icons/sala/apple-icon-180.png", sizes: "180x180" },
};

/** Ruta de la petición (`x-pathname` del middleware) sin query ni hash. */
function cleanPath(pathname: string | null | undefined): string | null {
  if (!pathname || !pathname.startsWith("/") || pathname.startsWith("//")) return null;
  return pathname.split(/[?#]/)[0];
}

/**
 * Metadatos por defecto de todas las páginas de un idioma (TXT-2, TXT-5,
 * SEO-6, SEO-8, MOV-1). Las páginas que definen los suyos los sustituyen
 * campo a campo; todas las URL absolutas salen de `siteUrl()`, así que un
 * cambio de dominio es solo la variable `NEXT_PUBLIC_SITE_URL`.
 *
 * No hay `alternates.canonical` aquí a propósito: heredado por una página que
 * no define el suyo, la marcaría como copia de la portada.
 */
export async function shellMetadata(locale: AppLocale, pathname?: string | null): Promise<Metadata> {
  const t = await getTranslations({ locale, namespace: "meta" });
  const base = siteUrl();
  const path = cleanPath(pathname);
  const title = t("defaultTitle");
  const description = t("description");

  return {
    metadataBase: new URL(base),
    applicationName: SITE_NAME,
    title: { template: `%s · ${SITE_NAME}`, default: title },
    description,
    verification: {
      google: "KE2RH_Qf5CXAs5mCSDvB_c_4T5C6B1KvHW2Rwb7q3aA",
    },
    appleWebApp: {
      capable: true,
      title: SITE_NAME,
      // "black" y no "black-translucent": la cabecera no reserva el alto de
      // la barra de estado, y en modo app quedaría debajo de la hora.
      statusBarStyle: "black",
    },
    formatDetection: { telephone: false, email: false, address: false },
    // Fase 8.5 M2: con `SALA_MARCA=1`, los iconos de «Sala» (M1). Sin leer
    // cookies: estos metadatos salen en todas las páginas, también estáticas.
    ...(salaMarcaForAll() ? { icons: SALA_ICONS } : {}),
    openGraph: {
      siteName: SITE_NAME,
      type: "website",
      locale: OG_LOCALE[locale],
      alternateLocale: routing.locales.filter((l) => l !== locale).map((l) => OG_LOCALE[l]),
      ...(path ? { url: `${base}${path}` } : {}),
      // Sin title/description/images a propósito: Next los rellena con el
      // título y la descripción de cada página y con la tarjeta de
      // `[locale]/opengraph-image`, así OG, la tarjeta de X y el <title>
      // nunca se contradicen (antes una página con título propio heredaba
      // el de la portada en OG y en X).
    },
    // Solo el formato: título, descripción e imagen salen del OG resuelto.
    twitter: {
      card: "summary_large_image",
    },
  };
}
