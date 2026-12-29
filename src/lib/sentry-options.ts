/**
 * KULTURA — Opciones comunes de Sentry (servidor, edge y navegador).
 *
 * Solo se envía lo necesario para arreglar un error: mensaje, traza de código,
 * ruta y el contexto que pone el logger. El SDK recoge más por defecto, así
 * que aquí se cierra en dos capas:
 *   1. `dataCollection`: el SDK no lo recoge;
 *   2. `beforeSend`: lo que quede en el evento se recorta antes de salir (vale
 *      aunque una versión nueva del SDK añada campos o cambie sus valores).
 *
 * Sin trazas de rendimiento: no se usan y llevarían las URL completas.
 *
 * Módulo sin dependencias: lo importa el logger, que va en todas las páginas.
 */

type EventLike = {
  user?: unknown;
  extra?: unknown;
  request?: { method?: string; url?: string };
  breadcrumbs?: { data?: Record<string, unknown> }[];
};

/** Quita la consulta y el fragmento de una URL (búsquedas, invitaciones, tokens). */
export function stripQuery(url: string): string {
  return url.split(/[?#]/, 1)[0];
}

/** Campos de un error de la base que pueden traer la fila entera. */
const ROW_FIELDS = new Set(["details", "hint"]);

/** Copia sin esos campos, a cualquier profundidad. */
function withoutRows(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(withoutRows);
  if (value === null || typeof value !== "object") return value;
  return Object.fromEntries(
    Object.entries(value)
      .filter(([key]) => !ROW_FIELDS.has(key))
      .map(([key, inner]) => [key, withoutRows(inner)]),
  );
}

/** Recorta el evento: fuera la persona y todo lo de la petición salvo método y ruta. */
export function scrubEvent<T extends object>(event: T): T {
  const e = event as EventLike;
  delete e.user;
  if (e.request) {
    const { method, url } = e.request;
    e.request = {
      ...(method ? { method } : {}),
      ...(url ? { url: stripQuery(url) } : {}),
    };
  }
  if (e.extra) e.extra = withoutRows(e.extra);
  for (const crumb of e.breadcrumbs ?? []) {
    if (!crumb.data) continue;
    for (const key of Object.keys(crumb.data)) {
      const value = crumb.data[key];
      if (key.startsWith("http.") || key === "arguments") delete crumb.data[key];
      else if (typeof value === "string") crumb.data[key] = stripQuery(value);
    }
  }
  return event;
}

export function sentryOptions() {
  return {
    dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,
    dataCollection: {
      userInfo: false,
      cookies: false,
      httpHeaders: false,
      httpBodies: [],
      urlQueryParams: false,
      graphQL: { document: false, variables: false },
      genAI: { inputs: false, outputs: false },
      mcp: { inputs: false, outputs: false },
      databaseQueryData: false,
      queues: false,
      stackFrameVariables: false,
    },
    beforeSend: scrubEvent,
  };
}
