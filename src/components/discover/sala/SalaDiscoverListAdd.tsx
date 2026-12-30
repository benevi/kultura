"use client";

// ============================================================
// KULTURA — Añadir a una lista desde Descubrir («Añadir título»)
// Con `/discover?list=<id>`, la franja que dice a qué lista se añade y el «+»
// de cada obra, que la pone en esa lista y no toca la biblioteca.
// ============================================================

import { useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { ApiError } from "@/lib/api/client";
import { addListItem, removeListItem } from "@/lib/lists/client";
import { SalaLink } from "@/components/sala/SalaLink";
import { useSalaToast } from "@/components/sala/SalaToast";
import { SalaDiscoverAddButton } from "./SalaDiscoverQuickAdd";

/** La lista a la que se añade, ya comprobada en el servidor (quien mira puede editarla). */
export interface DiscoverTargetList {
  id: string;
  name: string;
  /** Una lista de un solo formato: el selector de tipo no sale. */
  singleFormat: boolean;
  /** Los títulos que ya tiene. */
  mediaIds: string[];
}

export function SalaDiscoverListBanner({ list }: { list: DiscoverTargetList }) {
  const t = useTranslations("discover.sala");
  return (
    <div
      data-sala-discover-list=""
      className="mb-6 flex flex-wrap items-center justify-between gap-x-6 gap-y-1 bg-sala-panel px-4 py-2 text-sala-ink"
    >
      <p className="min-w-0 sala-type-text [overflow-wrap:anywhere]">{t("listAdding", { name: list.name })}</p>
      <SalaLink variant="standalone" href={`/lists/${list.id}`}>
        {t("listBack")}
      </SalaLink>
    </div>
  );
}

export function SalaDiscoverListAdd({ list, mediaId, title }: { list: DiscoverTargetList; mediaId: string; title: string }) {
  const t = useTranslations("discover.sala");
  const tL = useTranslations("lists");
  const tLib = useTranslations("library");
  const { show, showError } = useSalaToast();
  const [phase, setPhase] = useState<"idle" | "saving" | "added">(() => (list.mediaIds.includes(mediaId) ? "added" : "idle"));
  const busy = useRef(false);

  async function undo(itemId: string) {
    try {
      await removeListItem(list.id, itemId);
      setPhase("idle");
    } catch {
      showError(tL("removeError"));
    }
  }

  async function add() {
    if (busy.current || phase !== "idle") return;
    busy.current = true;
    setPhase("saving");
    try {
      const { id } = await addListItem(list.id, mediaId);
      setPhase("added");
      show({
        message: tL("added", { name: list.name }),
        type: "success",
        action: { label: tLib("undo"), onAction: () => void undo(id) },
      });
    } catch (e) {
      if (e instanceof ApiError && e.status === 409) {
        setPhase("added");
        show({ message: tL("alreadyIn", { name: list.name }), type: "info" });
      } else {
        setPhase("idle");
        showError(tL("errorAdding"));
      }
    } finally {
      busy.current = false;
    }
  }

  const added = phase === "added";
  return (
    <SalaDiscoverAddButton
      phase={phase}
      done={added}
      label={added ? t("listHas", { title }) : t("listAdd", { title })}
      onClick={add}
    />
  );
}
