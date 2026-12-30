"use client";

// ============================================================
// KULTURA — Compartir un ranking público (/best) · DIS-10, ACC-10
// Un único botón "Compartir": abre la hoja nativa del sistema (Web Share)
// y, si no la hay o falla, despliega un menú con "Copiar enlace", X y
// WhatsApp. Patrón disclosure (botón con `aria-expanded` que muestra un
// grupo de botones), no `role="menu"`: Esc lo cierra y devuelve el foco.
// Sin ToastProvider (la página vive fuera de `(app)`): el aviso de "copiado"
// es una región `aria-live` propia.
// ============================================================

import { useEffect, useId, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { KButton } from "@/components/ui/KButton";
import { preloadShareImage, prepareShareImage, shareNative } from "@/components/pwa/share";
import { CONTENIDO, TEXTO, salaButtonClasses } from "@/components/sala/sala-button-classes";

interface ShareRankingProps {
  /** Ruta con locale, p. ej. "/es/best/anime/2026". */
  path: string;
  title: string;
  /** `sala`: los botones de «Sala» (`SALA_MARCA`, la lee el servidor). */
  skin?: "sala";
}

/** El botón de «Sala» sin `SalaButton`: sus clases, para no sumar su JS a /best. */
function SalaShareButton({
  variant,
  className,
  icon,
  children,
  ...props
}: React.ComponentPropsWithRef<"button"> & { variant: "primary" | "secondary"; icon?: React.ReactNode }) {
  return (
    <button {...props} className={salaButtonClasses(variant, className)}>
      <span className={CONTENIDO}>
        {icon}
        <span className={TEXTO}>{children}</span>
      </span>
    </button>
  );
}

export function ShareRanking({ path, title, skin }: ShareRankingProps) {
  const sala = skin === "sala";
  const t = useTranslations("best.share");
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const menuId = useId();

  const fullUrl = () => new URL(path, window.location.origin).toString();
  const text = t("text", { title });

  // La tarjeta OG tiene que estar descargada ANTES del toque (Safari).
  useEffect(() => preloadShareImage(path), [path]);

  useEffect(() => {
    if (!open) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setOpen(false);
        toggleRef.current?.focus();
      }
    }
    function onPointer(e: PointerEvent) {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointer);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointer);
    };
  }, [open]);

  async function share() {
    if (open) {
      setOpen(false);
      return;
    }
    // Hoja nativa con la tarjeta del ranking (MOV-9); si no la hay de verdad
    // (p. ej. sin gesto), menú.
    if ((await shareNative({ title, text, url: fullUrl(), imagePath: path })) !== "unavailable") return;
    setOpen(true);
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(fullUrl());
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setCopied(false);
    }
  }

  function openWindow(url: string) {
    window.open(url, "_blank", "noopener,noreferrer");
  }

  const onX = () =>
    openWindow(`https://x.com/intent/post?text=${encodeURIComponent(text)}&url=${encodeURIComponent(fullUrl())}`);
  const onWhatsApp = () => openWindow(`https://wa.me/?text=${encodeURIComponent(`${text} ${fullUrl()}`)}`);

  const icon = (
    <svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 3v12M7 8l5-5 5 5M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6" />
    </svg>
  );

  return (
    <div ref={rootRef} role="group" aria-label={t("label")} className="flex flex-wrap items-center gap-2">
      {sala ? (
        <SalaShareButton
          ref={toggleRef}
          type="button"
          variant="primary"
          aria-expanded={open}
          aria-controls={menuId}
          onClick={share}
          onPointerEnter={() => void prepareShareImage(path)}
          onFocus={() => void prepareShareImage(path)}
          icon={icon}
        >
          {t("action")}
        </SalaShareButton>
      ) : (
      <KButton
        ref={toggleRef}
        type="button"
        variant="tonal"
        size="lg"
        aria-expanded={open}
        aria-controls={menuId}
        onClick={share}
        onPointerEnter={() => void prepareShareImage(path)}
        onFocus={() => void prepareShareImage(path)}
      >
        {icon}
        {t("action")}
      </KButton>
      )}
      {/* Atributo `hidden` (lo respeta el árbol de accesibilidad) y además la
          clase: con `flex` siempre puesta, la clase ganaría al atributo. */}
      {/* En móvil, rejilla de 2 columnas («Copiar enlace» ocupa la fila
          entera; X y WhatsApp debajo, a medias) para que ninguna opción quede
          sola en otra línea. Desde `sm`, en fila. */}
      <div
        id={menuId}
        hidden={!open}
        aria-label={t("menu")}
        role="group"
        className={`${open ? "grid sm:flex" : "hidden"} w-full grid-cols-2 gap-2 sm:w-auto sm:flex-wrap sm:items-center`}
      >
        {sala ? (
          <>
            <SalaShareButton type="button" variant="secondary" className="col-span-2" onClick={copy}>
              {t("copy")}
            </SalaShareButton>
            <SalaShareButton type="button" variant="secondary" aria-label={t("onX")} onClick={onX}>
              X
            </SalaShareButton>
            <SalaShareButton type="button" variant="secondary" aria-label={t("onWhatsApp")} onClick={onWhatsApp}>
              WhatsApp
            </SalaShareButton>
          </>
        ) : (
          <>
            <KButton type="button" variant="secondary" size="lg" className="col-span-2" onClick={copy}>
              {t("copy")}
            </KButton>
            <KButton type="button" variant="secondary" size="lg" aria-label={t("onX")} onClick={onX}>
              X
            </KButton>
            <KButton type="button" variant="secondary" size="lg" aria-label={t("onWhatsApp")} onClick={onWhatsApp}>
              WhatsApp
            </KButton>
          </>
        )}
      </div>
      <span role="status" aria-live="polite" className={sala ? "sala-type-small text-sala-success" : "text-sm font-bold text-accent-positive"}>
        {copied ? t("copied") : ""}
      </span>
    </div>
  );
}
