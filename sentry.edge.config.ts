// ============================================================
// KULTURA — Sentry (C1), runtime Edge (middleware.ts). Subconjunto del SDK
// compatible con el runtime Edge de Vercel (sin APIs de Node).
// Cargado por src/instrumentation.ts vía register().
//
// Sin NEXT_PUBLIC_SENTRY_DSN el SDK queda inactivo: no hace red, no lanza.
// ============================================================

import * as Sentry from "@sentry/nextjs";
import { sentryOptions } from "@/lib/sentry-options";

Sentry.init(sentryOptions());
