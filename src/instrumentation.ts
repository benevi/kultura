/**
 * Next.js instrumentation hook. Corre una vez al arrancar cada servidor.
 *
 * TIENE que estar en `src/`: con carpeta `src`, Next solo lo busca ahí y si está
 * en la raíz lo ignora sin avisar (lo vigila
 * tests/unit/plataforma/instrumentation-server.test.ts).
 *
 * 1. Inicializa Sentry (C1) para cada runtime — server.config para Route
 *    Handlers/Server Components, edge.config para middleware.ts. Sin
 *    NEXT_PUBLIC_SENTRY_DSN ambos quedan inactivos (no-op).
 * 2. Revisa los secretos server-only (E24), solo en Node.js. Si falta alguno se
 *    registra el error con la lista y el servidor sigue: quien necesite esa
 *    variable falla al usarla (`env` valida en el primer acceso), pero el resto
 *    de la web no se cae por ella.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    await import("../sentry.server.config");
    const { parseServerEnv } = await import("@/lib/env.server");
    try {
      parseServerEnv();
    } catch (err) {
      const { createLogger } = await import("@/lib/logger");
      createLogger("env").error("Variables de servidor inválidas o ausentes", { err });
    }
  }
  if (process.env.NEXT_RUNTIME === "edge") {
    await import("../sentry.edge.config");
  }
}

/**
 * Captura errores de Route Handlers / Server Components que Next.js no
 * expone a un error.tsx (p.ej. errores lanzados fuera del árbol de React).
 * Reenvía a Sentry — no-op si no hay DSN configurado.
 */
export async function onRequestError(
  ...args: Parameters<typeof import("@sentry/nextjs").captureRequestError>
) {
  const Sentry = await import("@sentry/nextjs");
  Sentry.captureRequestError(...args);
  // En Vercel la función se congela al responder: sin esto el envío se corta.
  const { flushSentryInBackground } = await import("@/lib/logger");
  flushSentryInBackground(Sentry);
}
