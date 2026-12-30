"use client";

// ============================================================
// KULTURA — El origen de la campaña llega hasta el alta (D-12)
//
// Las páginas públicas salen del CDN: en el servidor no se sabe con qué
// `utm_*` llegó la visita, así que sus enlaces a «Entrar» y «Crear cuenta» no
// los llevan. Esta pieza los añade al pulsar cualquiera de ellos, esté en la
// portada, en una ficha, en una lista o en una cabecera.
//
// Sin cookies ni almacenamiento: los `utm_*` viven en la URL y, mientras dure
// la página, en memoria (al pasar de una ficha a otra sin recargar).
// ============================================================

import { useEffect } from "react";
import { UTM_KEYS } from "@/lib/analytics/attribution";

type Campaign = Array<[string, string]>;

const LOGIN_PATH = /^\/(?:es|en)\/login\/?$/;
const UTM_MAX = 100;

/** Los `utm_*` de una URL; vacío si no hay `utm_source` (sin él no hay canal). */
export function campaignOf(search: string): Campaign {
  const params = new URLSearchParams(search);
  if (!params.get("utm_source")) return [];
  return UTM_KEYS.flatMap((key) => {
    const value = params.get(key);
    return value ? [[key, value.slice(0, UTM_MAX)] as [string, string]] : [];
  });
}

/** El enlace al login con la campaña; `null` si no es el login o ya la lleva. */
export function loginWithCampaign(href: string, origin: string, campaign: Campaign): string | null {
  if (campaign.length === 0 || !URL.canParse(href)) return null;
  const url = new URL(href);
  if (url.origin !== origin || !LOGIN_PATH.test(url.pathname) || url.searchParams.has("utm_source")) return null;
  for (const [key, value] of campaign) url.searchParams.set(key, value);
  return url.toString();
}

export function CampaignLinks() {
  useEffect(() => {
    let campaign = campaignOf(window.location.search);

    const onPress = (event: Event) => {
      const here = campaignOf(window.location.search);
      if (here.length > 0) campaign = here;
      const link = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>("a[href]") : null;
      if (!link) return;
      const href = loginWithCampaign(link.href, window.location.origin, campaign);
      if (href) {
        link.href = href;
        link.dataset.campaign = "";
      }
      // Un `Link` de Next navega con su propio `href`, no con el del DOM: el
      // clic no le llega y navega el navegador, con el enlace ya completo.
      if (event.type === "click" && link.dataset.campaign === "") event.stopPropagation();
    };

    // `pointerdown`: el botón central y el menú del derecho no hacen `click`.
    window.addEventListener("pointerdown", onPress, true);
    window.addEventListener("click", onPress, true);
    return () => {
      window.removeEventListener("pointerdown", onPress, true);
      window.removeEventListener("click", onPress, true);
    };
  }, []);

  return null;
}
