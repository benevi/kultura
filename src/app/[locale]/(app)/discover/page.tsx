import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { salaDescubrirEnabled } from "@/lib/flags/sala";
import { uuidSchema } from "@/lib/api/contracts/common";
import { getListAccess } from "@/lib/social/lists";
import { createClient } from "@/lib/supabase/server";
import { isDiscoverType } from "@/lib/discover/discover-config";
import type { DiscoverTargetList } from "@/components/discover/sala/SalaDiscoverListAdd";
import { DiscoverClient } from "./DiscoverClient";

interface SearchParams {
  type?: string;
  page?: string;
  /** E-DISCOVER-SEARCH-MERGE: búsqueda de texto dentro de Descubrir. */
  q?: string;
  /** «Añadir título» desde una lista: el «+» añade a ella (solo en «Sala»). */
  list?: string;
}

interface Props {
  params: Promise<{ locale: string }>;
  searchParams: Promise<SearchParams>;
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  return {
    title: locale === "es" ? "Descubrir" : "Discover",
  };
}

/**
 * La lista a la que se añade, si quien mira puede editarla. Con cualquier
 * otra cosa (id inventado, lista ajena, fallo), Descubrir normal.
 */
async function readTargetList(listId: string): Promise<(DiscoverTargetList & { mediaType: string }) | null> {
  if (!uuidSchema.safeParse(listId).success) return null;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;
  const access = await getListAccess(listId, user.id);
  if (!access.canEdit || !access.mediaType) return null;
  const [list, items] = await Promise.all([
    supabase.from("lists").select("name").eq("id", listId).maybeSingle(),
    supabase.from("list_items").select("media_id").eq("list_id", listId),
  ]);
  if (!list.data) return null;
  return {
    id: listId,
    name: list.data.name,
    mediaType: access.mediaType,
    singleFormat: access.mediaType !== "mixed",
    // Si falla o la lista es enorme, el «+» sale igual y el servidor dice que ya estaba.
    mediaIds: (items.data ?? []).map((row) => row.media_id),
  };
}

// E59 F2: el fetch de datos se movió a /api/discover (lo llama el cliente),
// por lo que esta página ya no hace fetch server-side. Solo resuelve los params
// de URL y delega en DiscoverClient, que pide los datos al Route Handler.
export default async function DiscoverPage({ searchParams }: Props) {
  const resolvedSearchParams = await searchParams;
  const requestedType = resolvedSearchParams.type ?? "movie";
  const page = Math.max(1, parseInt(resolvedSearchParams.page ?? "1", 10) || 1);
  const q = resolvedSearchParams.q?.trim() ?? "";

  // Fase 8.5 D1: Descubrir en «Sala» (bandera SALA_DESCUBRIR: 0, prueba o 1).
  // Los textos de su zona de avisos, los mismos que en la ficha y la
  // biblioteca: van por aquí para no mandar todo `media_detail` a cada página
  // con sesión (REN-5).
  const tMedia = (await salaDescubrirEnabled()) ? await getTranslations("media_detail") : null;
  const target = tMedia && resolvedSearchParams.list ? await readTargetList(resolvedSearchParams.list).catch(() => null) : null;
  // Una lista de un solo formato no admite otro: se enseña el suyo.
  const type = target?.singleFormat && isDiscoverType(target.mediaType) ? target.mediaType : requestedType;
  const sala = tMedia
    ? {
        targetList: target
          ? { id: target.id, name: target.name, singleFormat: target.singleFormat, mediaIds: target.mediaIds }
          : null,
        toastLabels: {
          region: tMedia("salaToastRegion"),
          dismiss: tMedia("salaToastDismiss"),
          hint: tMedia("salaToastHint"),
        },
      }
    : null;

  return (
    <main className="page-grid py-8">
      <DiscoverClient
        currentType={type}
        currentPage={page}
        currentQuery={q}
        sala={sala}
      />
    </main>
  );
}
