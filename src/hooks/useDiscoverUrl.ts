// ============================================================
// KULTURA — Estado de Descubrir en la URL y navegación (E59, E88)
//
// La URL es la única fuente de verdad: tipo, página, búsqueda y filtros. Este
// hook la lee (filtros activos, query string estable para el fetch) y la
// escribe (cambio de tipo, de filtro, búsqueda, página). Los filtros se
// escriben por `paramKey` (contrato del backend), no por la clave de la UI.
// ============================================================

import { useMemo } from "react";
import { useSearchParams } from "next/navigation";
import { useRouter } from "@/i18n/navigation";
import { DEFAULT_DISCOVER_SORT, TYPE_FILTERS, paramKeyFor, type DiscoverType } from "@/lib/discover/type-filters";

/**
 * Todos los parámetros de filtro que /api/discover parsea (discover-params.ts).
 * `type`/`page` van aparte. Incluye los `paramKey` que difieren de la clave de
 * la UI (E88: rating, seasons, gamemode, playtime): si faltaran aquí, el fetch
 * los perdería al reconstruir la query.
 */
export const DISCOVER_FILTER_PARAM_KEYS = [
  "genre",
  "year",
  "platform",
  "sort",
  "status",
  "demografia",
  "duracion",
  "temporadas",
  "volumenes",
  "horas",
  "editorial",
  "formato",
  "idioma",
  "rating",
  "seasons",
  "gamemode",
  "playtime",
  "estado",
] as const;

/** Triggers cuyo valor en la URL es CSV (string[]). El resto es single. */
const MULTI_KINDS = new Set(["multi", "searchable"]);

export interface DiscoverUrlOptions {
  /**
   * Fase 8.5 D2 («Sala»): filtros, orden y página con `history.pushState`
   * (Next lo sincroniza con `useSearchParams`) sin ir al servidor, como la
   * biblioteca (B2). Con `router.push` la página se vuelve a montar
   * (`loading.tsx`): el panel de filtros se cerraba y el foco se perdía. El
   * tipo y la búsqueda siguen con `router.push`.
   */
  shallow?: boolean;
}

export function useDiscoverUrl(type: DiscoverType, query: string, { shallow = false }: DiscoverUrlOptions = {}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const isSearching = query.trim().length > 0;

  // Cadena estable de los filtros presentes → dependencia del fetch.
  const filterQuery = useMemo(() => {
    const out = new URLSearchParams();
    for (const key of DISCOVER_FILTER_PARAM_KEYS) {
      const v = searchParams.get(key);
      if (v) out.set(key, v);
    }
    return out.toString();
  }, [searchParams]);

  // Lo que se pide a la API: sin orden en la URL, el de por defecto viaja
  // explícito (otra entrada en la caché de borde que la de antes, por
  // popularidad). La búsqueda va por relevancia y no lo lleva.
  const fetchQuery = useMemo(() => {
    const out = new URLSearchParams(filterQuery);
    if (!isSearching && !out.has("sort")) out.set("sort", DEFAULT_DISCOVER_SORT);
    return out.toString();
  }, [filterQuery, isSearching]);

  // Filtros activos por clave de UI, leídos por paramKey: multi → array.
  const activeFilters = useMemo(() => {
    const out: Record<string, string | string[]> = {};
    for (const trigger of TYPE_FILTERS[type]) {
      const raw = searchParams.get(paramKeyFor(trigger.key));
      if (MULTI_KINDS.has(trigger.kind)) {
        out[trigger.key] = raw
          ? raw
              .split(",")
              .map((v) => v.trim())
              .filter(Boolean)
          : [];
      } else {
        out[trigger.key] = raw ?? "all";
      }
    }
    return out;
  }, [type, searchParams]);

  // «Añadir título» desde una lista: el destino sigue en la URL al cambiar de
  // tipo, buscar o quitar filtros.
  const targetList = searchParams.get("list");
  const base = (entries: Record<string, string>) => {
    const params = new URLSearchParams(entries);
    if (targetList) params.set("list", targetList);
    return params;
  };

  const go = (params: URLSearchParams) => router.push(`/discover?${params.toString()}`);
  // Sin servidor: la página lee `page` de la URL (`urlPage`) y pide los datos sola.
  const goShallow = (params: URLSearchParams) =>
    shallow ? window.history.pushState(null, "", `${window.location.pathname}?${params.toString()}`) : go(params);

  // La página de la URL (con `shallow`, la del servidor se queda atrás).
  const urlPage = Math.max(1, parseInt(searchParams.get("page") ?? "1", 10) || 1);

  return {
    isSearching,
    /** Filtros para la API: los de la URL y el orden por defecto si no hay otro. */
    fetchQuery,
    activeFilters,
    /** Hay algún filtro en la URL (distingue "0 con filtros" de catálogo vacío). */
    hasActiveFilters: filterQuery !== "",
    /** La página de la URL. */
    page: urlPage,

    /**
     * Cambio de tipo: ?type=X&page=1 y FUERA los filtros (difieren por tipo).
     * La búsqueda se conserva: "búscame esto mismo en series".
     */
    changeType(newType: string) {
      const params = base({ type: newType, page: "1" });
      if (isSearching) params.set("q", query.trim());
      go(params);
    },

    /** Busca dentro de /discover: escribe `q`, página 1, conserva el tipo. */
    submitSearch(q: string) {
      const params = base({ type, page: "1", q });
      go(params);
    },

    /** Limpia búsqueda o filtros: vuelve al catálogo del tipo activo. */
    resetToCatalog() {
      go(base({ type, page: "1" }));
    },

    /** Cambio de un filtro sobre la URL actual, siempre a la página 1. */
    changeFilter(key: string, value: string | string[]) {
      const paramKey = paramKeyFor(key);
      const params = new URLSearchParams(searchParams.toString());
      if (value === "all") {
        params.delete(paramKey);
      } else if (Array.isArray(value)) {
        if (value.length === 0) params.delete(paramKey);
        else params.set(paramKey, value.join(","));
      } else {
        params.set(paramKey, value);
      }
      params.set("type", type);
      params.set("page", "1");
      goShallow(params);
    },

    /**
     * Fase 8.5 D2: quita todos los filtros y deja el orden (como «Quitar
     * filtros» de la biblioteca), en la página 1.
     */
    clearFilters() {
      const params = base({ type, page: "1" });
      const sort = searchParams.get("sort");
      if (sort) params.set("sort", sort);
      goShallow(params);
    },

    /** Otra página; `q` y los filtros ya viajan en la URL actual. */
    goToPage(page: number) {
      const params = new URLSearchParams(searchParams.toString());
      params.set("type", type);
      params.set("page", String(page));
      goShallow(params);
    },
  };
}
