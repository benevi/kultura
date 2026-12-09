// ============================================================
// KULTURA — Ficha de un título (PÚBLICA, D-01)
// Ruta: /[locale]/media/[type]/[id]
// Tipos: movie, tv, anime, manga, book, comic, game
//
// Vive FUERA de `(app)`: cualquiera la abre sin cuenta (enlaces de perfiles,
// listas, rankings y buscadores). Con sesión, `media/layout.tsx` pone la
// cabecera y la barra de la app y aquí se añaden biblioteca y afinidad; sin
// sesión, cabecera pública y CTA "Añadir a mi biblioteca" → registro con
// `next` de vuelta a esta ficha.
//
// Con la bandera `FICHA_ISR` encendida, el middleware manda a los visitantes
// sin sesión a la copia cacheable (`app/[locale]/media-anonima`); esta sigue
// siendo la de quien tiene sesión o la cookie de prueba de «Sala».
//
// Datos del proveedor: 24 h en la caché de datos (`loadMediaDetailResult`).
// Solo un título que no existe da 404; si el proveedor no responde (plazo,
// 429, 5xx o disyuntor abierto), `error.tsx` pinta «Reintentar», como la copia
// cacheable. Antes los dos casos daban 404. Lo del
// usuario (biblioteca, afinidad) se pide aparte y nunca se cachea. Metadatos y
// pintado: `src/lib/media/ficha-page.tsx`.
// ============================================================

import * as React from "react";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { getViewer } from "@/lib/media/viewer";
import { loadMediaDetailResult } from "@/lib/media/detail-data";
import { salaFicha3dEnabled, salaFichaEnabled } from "@/lib/flags/sala";
import { fichaMetadata, renderFicha } from "@/lib/media/ficha-page";

interface Props {
  params: Promise<{ locale: string; type: string; id: string }>;
}

// `React.cache` existe en el React de servidor de Next; en tests, la función.
const dedupe: <T extends (...args: never[]) => unknown>(fn: T) => T =
  (React as unknown as { cache?: <T>(fn: T) => T }).cache ?? ((fn) => fn);

/** Metadatos y página piden la misma ficha: una sola carga por petición. */
const loadDetail = dedupe(loadMediaDetailResult);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, type, id } = await params;
  const r = await loadDetail(type, id, locale);
  return fichaMetadata(locale, r.status === "ok" ? r.data : null);
}

export default async function MediaDetailPage({ params }: Props) {
  const { locale, type, id } = await params;
  const r = await loadDetail(type, id, locale);
  if (r.status === "missing") notFound();
  // Lo recoge `error.tsx` (ErrorState con «Reintentar»); no se cachea.
  if (r.status === "unavailable") throw new Error("ficha no disponible ahora");
  const data = r.data;
  const viewer = await getViewer();
  return renderFicha({ locale, data, viewer, sala: salaFichaEnabled(), sala3d: salaFicha3dEnabled() });
}
