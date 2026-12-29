// ============================================================
// KULTURA — Sentry (C1), runtime servidor (Node.js — Route Handlers,
// Server Components). Cargado por src/instrumentation.ts vía register().
//
// Sin NEXT_PUBLIC_SENTRY_DSN el SDK queda inactivo: no hace red, no lanza.
// ============================================================

import * as Sentry from "@sentry/nextjs";
import { sentryOptions } from "@/lib/sentry-options";

Sentry.init(sentryOptions());
