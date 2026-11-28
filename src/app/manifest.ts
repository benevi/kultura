import type { MetadataRoute } from "next";
import es from "../../messages/es.json";
import { routing } from "@/i18n/routing";
import { SITE_NAME, shellBackgroundHex } from "@/i18n/metadata";
import { salaMarcaForAll } from "@/lib/flags/sala";

/**
 * MOV-1: manifest de la PWA (`/manifest.webmanifest`, Next añade el `<link>`).
 *
 * - `start_url` es la portada del idioma por defecto y no `/home`: quien
 *   instala sin cuenta acabaría en el login (VERIF-B); con sesión, la portada
 *   ya lleva a Inicio.
 * - Colores = hex real de `--surface-base` (VERIF-B), igual que `themeColor`.
 * - Un manifest no se puede servir por idioma: va en el idioma por defecto.
 * - Fase 8.5 M2: con `SALA_MARCA=1`, los iconos del logo D1 (`/icons/sala/`).
 *   Con `prueba` no: la app instalada es de todos, no de quien lleva la cookie.
 *   Con `1`, también el fondo y la barra pasan al fondo de «Sala» (M3).
 */
export default function manifest(): MetadataRoute.Manifest {
  const home = `/${routing.defaultLocale}`;
  const dir = salaMarcaForAll() ? "/icons/sala" : "/icons";
  return {
    id: "/",
    name: SITE_NAME,
    short_name: SITE_NAME,
    description: es.meta.description,
    lang: routing.defaultLocale,
    dir: "ltr",
    start_url: home,
    scope: "/",
    display: "standalone",
    background_color: shellBackgroundHex(),
    theme_color: shellBackgroundHex(),
    categories: ["entertainment", "lifestyle", "books"],
    icons: [
      { src: `${dir}/icon-192.png`, sizes: "192x192", type: "image/png", purpose: "any" },
      { src: `${dir}/icon-512.png`, sizes: "512x512", type: "image/png", purpose: "any" },
      { src: `${dir}/maskable-512.png`, sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      {
        name: es.nav.library,
        url: `${home}/library`,
        icons: [{ src: `${dir}/icon-192.png`, sizes: "192x192", type: "image/png" }],
      },
      {
        name: es.nav.discover,
        url: `${home}/discover`,
        icons: [{ src: `${dir}/icon-192.png`, sizes: "192x192", type: "image/png" }],
      },
    ],
    share_target: SHARE_TARGET,
  };
}

/**
 * MOV-9: con la app instalada, aparece en la hoja de Compartir del sistema.
 * Lo compartido (p. ej. un enlace de TMDB) abre la búsqueda: lo recibe
 * `src/app/[locale]/share/route.ts`. Forma de la especificación (Web Share
 * Target, `params` como objeto); el tipo de Next la describe distinta.
 */
export const SHARE_TARGET = {
  action: `/${routing.defaultLocale}/share`,
  method: "GET",
  enctype: "application/x-www-form-urlencoded",
  params: { title: "title", text: "text", url: "url" },
} as const;
