"use client";

// KULTURA — Cuerpo de Descubrir: esqueleto, rejilla o
// estado vacío según haya búsqueda, filtros o nada.

import { useTranslations } from "next-intl";
import type { MediaItem } from "@/types/media";
import { MediaGrid } from "@/components/media/MediaGrid";
import { QuickAddButton } from "@/components/media/QuickAddButton";
import { GoogleBooksAttribution } from "@/components/media/GoogleBooksAttribution";
import { googleBooksVolumeId } from "@/lib/media/google-books";
import { cn } from "@/lib/utils/index";
import { DISCOVER_SKELETON_CELLS } from "@/components/discover/discover-icons";

export interface DiscoverResultsProps {
  loading: boolean;
  items: MediaItem[];
  /** Agregado: badge de tipo por card (aquí los tipos se mezclan). */
  showType: boolean;
  /** Fase 8.2 (bandera QUICK_ADD): botón «+» en cada tarjeta. */
  quickAdd?: boolean;
  query: string;
  isSearching: boolean;
  hasActiveFilters: boolean;
  onClearSearch: () => void;
  onClearFilters: () => void;
}

export function DiscoverResults({
  loading,
  items,
  showType,
  quickAdd = false,
  query,
  isSearching,
  hasActiveFilters,
  onClearSearch,
  onClearFilters,
}: DiscoverResultsProps) {
  const t = useTranslations("discover");
  const tF = useTranslations("filters");
  const tS = useTranslations("search");

  if (loading) {
    return (
      <div className="animate-pulse grid grid-cols-2 md:grid-cols-12 auto-rows-[130px] md:auto-rows-[150px] grid-flow-row-dense gap-5">
        {DISCOVER_SKELETON_CELLS.map((cellClass, i) => (
          <div key={i} className={cn("bg-surface-elevated rounded-bento", cellClass)} />
        ))}
      </div>
    );
  }

  if (items.length > 0) {
    // Respaldo de la búsqueda de libros y de cómic: resultados de Google Books.
    const fromGoogleBooks = items.some((item) => googleBooksVolumeId(item) !== null);
    return (
      <>
        <MediaGrid
          items={items}
          showType={showType}
          layout="bento"
          renderAction={quickAdd ? (item) => <QuickAddButton mediaId={item.id} title={item.title} /> : undefined}
        />
        {fromGoogleBooks && <GoogleBooksAttribution label={tS("googleBooksResults")} className="mt-4" />}
      </>
    );
  }

  return (
    <div className="text-center py-16">
      {isSearching ? (
        <>
          <p data-testid="discover-empty" className="text-muted">
            {tS("noResults")} &ldquo;{query}&rdquo;
          </p>
          <button
            onClick={onClearSearch}
            className="text-accent-info text-sm mt-2 hover:text-accent-info/80 transition-colors"
          >
            {tF("reset")}
          </button>
        </>
      ) : hasActiveFilters ? (
        <>
          {/* 0 resultados CON filtros: ofrecer limpiar. */}
          <p data-testid="discover-empty" className="text-muted">
            {t("noResults")}
          </p>
          <button
            onClick={onClearFilters}
            className="text-accent-info text-sm mt-2 hover:text-accent-info/80 transition-colors"
          >
            {tF("reset")}
          </button>
        </>
      ) : (
        // Catálogo base vacío (sin filtros): no hay nada que limpiar.
        <p className="text-muted">{t("noResults")}</p>
      )}
    </div>
  );
}
