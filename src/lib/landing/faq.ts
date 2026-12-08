// ============================================================
// KULTURA — Preguntas frecuentes de la landing (CRE-10, SEO-9)
//
// Una sola lista para la sección visible y para el JSON-LD `FAQPage`: Google
// exige que el marcado repita EXACTAMENTE lo que se ve en la página.
// ============================================================

/** Orden de las preguntas. `demo` solo existe si la cuenta demo está configurada. */
export const FAQ_KEYS = ["what", "demo", "privacy", "data", "ai"] as const;
/**
 * Con «Sala» (`SALA_ENTRADA=1`, En6a): entra «¿Puedo traer lo que tengo en
 * otra app?» la primera y sale «¿Qué puedo apuntar?», que repite el hero y
 * «Lo que hay dentro» (textos v2).
 */
export const FAQ_KEYS_SALA = ["import", "privacy", "demo", "data", "ai"] as const;
export type FaqKey = (typeof FAQ_KEYS)[number] | (typeof FAQ_KEYS_SALA)[number];

export interface FaqItem {
  key: FaqKey;
  q: string;
  a: string;
}

/** Preguntas visibles: todas salvo la demo cuando no hay demo. */
export function faqKeys(hasDemo: boolean, sala = false): FaqKey[] {
  const keys: readonly FaqKey[] = sala ? FAQ_KEYS_SALA : FAQ_KEYS;
  return keys.filter((k) => hasDemo || k !== "demo");
}

/** Marcado `FAQPage` de schema.org con las mismas preguntas y respuestas. */
export function faqJsonLd(items: FaqItem[]) {
  return {
    "@type": "FAQPage",
    mainEntity: items.map((it) => ({
      "@type": "Question",
      name: it.q,
      acceptedAnswer: { "@type": "Answer", text: it.a },
    })),
  };
}
