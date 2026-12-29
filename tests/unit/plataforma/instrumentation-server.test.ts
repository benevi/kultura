/**
 * Sentry en el servidor: que arranque y que envíe solo lo necesario.
 * Con carpeta `src`, Next ignora sin avisar un `instrumentation.ts` en la raíz.
 */
import { describe, it, expect } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { scrubEvent, sentryOptions, stripQuery } from "@/lib/sentry-options";

const ROOT = path.resolve(__dirname, "../../..");
const read = (file: string) => readFileSync(path.join(ROOT, file), "utf8");

describe("instrumentation del servidor", () => {
  it("está en src/, donde Next lo busca, y no en la raíz", () => {
    expect(existsSync(path.join(ROOT, "src/instrumentation.ts"))).toBe(true);
    expect(existsSync(path.join(ROOT, "instrumentation.ts"))).toBe(false);
  });

  it("servidor, edge y navegador usan las opciones comunes", () => {
    for (const file of ["sentry.server.config.ts", "sentry.edge.config.ts", "src/lib/logger.ts"]) {
      expect(read(file), file).toContain("Sentry.init(sentryOptions())");
    }
  });
});

describe("opciones de Sentry", () => {
  it("no activa la recogida de ningún dato opcional del SDK", () => {
    const flat = JSON.stringify(sentryOptions().dataCollection);
    expect(flat).not.toContain("true");
    expect(sentryOptions().dataCollection.httpBodies).toEqual([]);
    expect(sentryOptions()).not.toHaveProperty("tracesSampleRate");
  });

  it("recorta el evento a método y ruta", () => {
    const event = scrubEvent({
      message: "fallo",
      user: { ip_address: "192.0.2.1", id: "u1" },
      request: {
        method: "POST",
        url: "https://ejemplo.test/es/search?q=hola#x",
        data: { campo: "valor" },
        headers: { "user-agent": "x" },
        cookies: { a: "b" },
        query_string: "q=hola",
        env: { REMOTE_ADDR: "192.0.2.1" },
      },
      breadcrumbs: [
        { category: "fetch", data: { url: "/api/search?q=hola", "http.query": "q=hola", status_code: 500 } },
        { category: "ui.click" },
      ],
      extra: { reference: "R-1", err: { code: "23514", message: "m", details: "fila", hint: "h" }, list: [{ details: "fila", id: 1 }] },
    });
    expect(event).toEqual({
      message: "fallo",
      request: { method: "POST", url: "https://ejemplo.test/es/search" },
      breadcrumbs: [
        { category: "fetch", data: { url: "/api/search", status_code: 500 } },
        { category: "ui.click" },
      ],
      extra: { reference: "R-1", err: { code: "23514", message: "m" }, list: [{ id: 1 }] },
    });
    expect(sentryOptions().beforeSend).toBe(scrubEvent);
  });

  it("stripQuery deja intacta una ruta sin consulta", () => {
    expect(stripQuery("/es/home")).toBe("/es/home");
  });
});
