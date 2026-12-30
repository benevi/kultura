/**
 * Tests unitarios — middleware: cabeceras de plataforma.
 *
 * - SEG-4a: cualquier petición con cabecera `Next-Action` se corta con 400
 *   antes de tocar Supabase (la app no usa Server Actions; cierra la vía de
 *   DoS de Next 14 hasta la actualización a Next 15).
 * - SEG-10: el nonce viaja en la cabecera de la PETICIÓN (la que lee Next para
 *   firmar sus scripts), nunca en la de la respuesta.
 * - `x-pathname`: la ruta y la query originales viajan a los Server Components
 *   en la cabecera de la petición (la usa el layout de `(app)` para el `next`).
 * - D-02 (F-22): las rutas cacheables (portada, rankings, legales, /offline)
 *   no llevan CSP del middleware (la fija la pone next.config.mjs), ni
 *   consultan la sesión, ni mandan cookies; sin cookie `sb-` tampoco se
 *   consulta Auth en el resto.
 */
// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";
import { middleware } from "@/middleware";

const getUser = vi.fn(async () => ({ data: { user: null }, error: null }));

vi.mock("@supabase/ssr", () => ({
  createServerClient: () => ({ auth: { getUser } }),
}));

// next-intl importa `next/server` sin extensión y Node ESM no lo resuelve en
// vitest con Next 14. El doble reproduce lo que hace su `next()` real
// (dist/esm/.../middleware.js): copia las cabeceras de la petición y añade la
// del locale.
vi.mock("next-intl/middleware", async () => {
  const { NextResponse } = await import("next/server");
  return {
    default: () => (request: NextRequest) => {
      const headers = new Headers(request.headers);
      headers.set("X-NEXT-INTL-LOCALE", "es");
      const res = NextResponse.next({ request: { headers } });
      // Como el real en producción: recuerda el idioma con una cookie.
      res.cookies.set("NEXT_LOCALE", "es");
      return res;
    },
  };
});

function req(method: string, path: string, headers: Record<string, string> = {}) {
  return new NextRequest(`https://kultura.test${path}`, { method, headers });
}

/** Petición de alguien con la sesión abierta (cookie de Supabase). */
const SESSION = { cookie: "sb-proyecto-auth-token=token" };

/** Cabecera que Next reenvía a la petición (NextResponse.next({ request })). */
function forwarded(res: Response, name: string) {
  return res.headers.get(`x-middleware-request-${name}`);
}

beforeEach(() => {
  getUser.mockClear();
});

describe("SEG-4a — Server Actions bloqueadas", () => {
  it("POST con Next-Action a una página → 400 sin cuerpo", async () => {
    const res = await middleware(req("POST", "/es", { "Next-Action": "abc123" }));
    expect(res.status).toBe(400);
    expect(await res.text()).toBe("");
  });

  it("la cabecera se reconoce sin importar mayúsculas ni método ni ruta", async () => {
    for (const [method, path] of [
      ["POST", "/api/library"],
      ["GET", "/en/best/movie/2026"],
      ["PUT", "/"],
    ] as const) {
      const res = await middleware(req(method, path, { "next-action": "x" }));
      expect(res.status).toBe(400);
    }
  });

  it("corta antes de consultar la sesión (no gasta una llamada a Supabase)", async () => {
    await middleware(req("POST", "/es", { "Next-Action": "abc123" }));
    expect(getUser).not.toHaveBeenCalled();
  });

  it("sin la cabecera la petición sigue su curso", async () => {
    const res = await middleware(req("POST", "/api/library", SESSION));
    expect(res.status).not.toBe(400);
    expect(getUser).toHaveBeenCalledTimes(1);
  });
});

describe("SEG-10 — x-nonce fuera de la respuesta", () => {
  it.each(["/es", "/es/library", "/api/discover"])("%s: la respuesta no lleva x-nonce", async (path) => {
    const res = await middleware(req("GET", path));
    expect(res.headers.get("x-nonce")).toBeNull();
  });

  it.each(["/es/library", "/es/login", "/es/u/benevi", "/api/discover"])(
    "%s: el nonce de la CSP de la respuesta llega a la petición",
    async (path) => {
      const res = await middleware(req("GET", path));
      const csp = res.headers.get("content-security-policy") ?? "";
      const nonce = /'nonce-([^']+)'/.exec(csp)?.[1];
      expect(nonce).toBeTruthy();
      expect(forwarded(res, "x-nonce")).toBe(nonce);
      expect(forwarded(res, "content-security-policy")).toBe(csp);
    }
  );
});

describe("x-pathname en la petición", () => {
  it("página: ruta + query originales", async () => {
    const res = await middleware(req("GET", "/es/library?status=watching&page=2"));
    expect(forwarded(res, "x-pathname")).toBe("/es/library?status=watching&page=2");
  });

  it("API: también se reenvía", async () => {
    const res = await middleware(req("GET", "/api/search?q=dune"));
    expect(forwarded(res, "x-pathname")).toBe("/api/search?q=dune");
  });

  it("un x-pathname enviado por el cliente se sobrescribe", async () => {
    const res = await middleware(
      req("GET", "/es/library", { "x-pathname": "https://evil.example/" })
    );
    expect(forwarded(res, "x-pathname")).toBe("/es/library");
  });

  it("la respuesta al navegador no expone x-pathname", async () => {
    const res = await middleware(req("GET", "/es/library"));
    expect(res.headers.get("x-pathname")).toBeNull();
  });
});

describe("D-02 — rutas cacheables en el CDN", () => {
  const STATIC = [
    "/es",
    "/en",
    "/es/best",
    "/es/best/anime",
    "/es/best/movie/2026",
    "/en/best/game/2025",
    "/es/privacy",
    "/en/terms",
    "/es/legal",
    "/es/accessibility",
    "/es/help",
    "/es/offline",
  ];
  const DYNAMIC = [
    "/es/login",
    "/es/u/benevi",
    "/es/media/movie/603",
    "/es/home",
    "/es/welcome",
    "/es/report",
    "/es/reset-password",
    "/es/bestias",
    "/api/discover",
  ];

  it.each(STATIC)("%s: sin CSP del middleware ni nonce en la petición", async (path) => {
    const res = await middleware(req("GET", path, SESSION));
    expect(res.headers.get("content-security-policy")).toBeNull();
    expect(forwarded(res, "content-security-policy")).toBeNull();
    expect(forwarded(res, "x-nonce")).toBeNull();
  });

  it.each(STATIC)("%s: no consulta la sesión aunque haya cookie", async (path) => {
    await middleware(req("GET", path, SESSION));
    expect(getUser).not.toHaveBeenCalled();
  });

  it.each(STATIC)("%s: la respuesta no manda cookies (las sacaría de la caché)", async (path) => {
    const res = await middleware(req("GET", path, SESSION));
    expect(res.headers.get("set-cookie")).toBeNull();
  });

  it("sigue pasando por next-intl (idioma) y por x-pathname", async () => {
    const res = await middleware(req("GET", "/es/best/movie/2026?utm_source=x"));
    expect(forwarded(res, "x-next-intl-locale")).toBe("es");
    expect(forwarded(res, "x-pathname")).toBe("/es/best/movie/2026?utm_source=x");
  });

  it.each(DYNAMIC)("%s: conserva la CSP con nonce", async (path) => {
    const res = await middleware(req("GET", path, SESSION));
    expect(res.headers.get("content-security-policy")).toMatch(/script-src 'self' 'nonce-[^']+'/);
  });
});

describe("F-22 — sin cookie de Supabase no se consulta Auth", () => {
  it("visitante anónimo en una página dinámica: ninguna llamada a getUser", async () => {
    const res = await middleware(req("GET", "/es/login"));
    expect(getUser).not.toHaveBeenCalled();
    expect(res.headers.get("content-security-policy")).toMatch(/'nonce-/);
  });

  it("visitante anónimo en la API: tampoco", async () => {
    await middleware(req("GET", "/api/search?q=dune"));
    expect(getUser).not.toHaveBeenCalled();
  });

  it("con la cookie (aunque vaya troceada en .0/.1) sí se valida la sesión", async () => {
    await middleware(
      req("GET", "/es/home", { cookie: "sb-proyecto-auth-token.0=a; sb-proyecto-auth-token.1=b" })
    );
    expect(getUser).toHaveBeenCalledTimes(1);
  });

  it("otras cookies no cuentan como sesión", async () => {
    await middleware(req("GET", "/es/home", { cookie: "NEXT_LOCALE=es; _vercel=1" }));
    expect(getUser).not.toHaveBeenCalled();
  });
});

describe("F-22 — /api/csp-report no pasa por la sesión", () => {
  it("con cookie de sesión tampoco consulta Auth (los informes llegan solos y a ráfagas)", async () => {
    const res = await middleware(req("POST", "/api/csp-report", SESSION));
    expect(getUser).not.toHaveBeenCalled();
    expect(res.status).toBe(200);
    expect(res.headers.get("x-middleware-next")).toBe("1");
  });
});

describe("revisión #47 — navegación del router desde una ruta con CSP fija", () => {
  // Lo que llega al middleware del `fetch` del router: Next le quita `RSC`,
  // `Next-Router-State-Tree` y `_rsc`; quedan `Sec-Fetch-Dest` y `Referer`.
  const ROUTER = (from: string) => ({ ...SESSION, "sec-fetch-dest": "empty", referer: `https://kultura.test${from}` });
  const DOCUMENT = (from: string) => ({ ...SESSION, "sec-fetch-dest": "document", referer: `https://kultura.test${from}` });

  it.each(["/es/privacy", "/es", `/es/best/anime/2026`, "/en/offline"])(
    "de %s a /es/settings: respuesta no RSC (409) para que el router cargue el documento",
    async (from) => {
      const res = await middleware(req("GET", "/es/settings", ROUTER(from)));
      expect(res.status).toBe(409);
      expect(res.headers.get("content-type")).toBeNull();
      expect(res.headers.get("cache-control")).toBe("no-store");
      expect(getUser).not.toHaveBeenCalled();
    },
  );

  it("también hacia /u, /media y /login (y su precarga, que es el mismo fetch)", async () => {
    for (const to of ["/es/u/benevi", "/es/media/movie/603", "/es/login"]) {
      expect((await middleware(req("GET", to, ROUTER("/es/terms")))).status).toBe(409);
    }
  });

  it("una carga de documento normal (enlace <a>) desde una página cacheable pasa con su nonce", async () => {
    const res = await middleware(req("GET", "/es/settings", DOCUMENT("/es/privacy")));
    expect(res.status).toBe(200);
    expect(res.headers.get("content-security-policy")).toMatch(/'nonce-/);
  });

  it("entre páginas con nonce, el router navega como siempre", async () => {
    const res = await middleware(req("GET", "/es/settings", ROUTER("/es/home")));
    expect(res.status).toBe(200);
    expect(res.headers.get("content-security-policy")).toMatch(/'nonce-/);
  });

  it("hacia otra página cacheable no se toca (misma CSP fija)", async () => {
    const res = await middleware(req("GET", "/es/terms", ROUTER("/es/privacy")));
    expect(res.status).toBe(200);
    expect(res.headers.get("content-security-policy")).toBeNull();
  });

  it("la API (fetch de los componentes) no se ve afectada", async () => {
    const res = await middleware(req("GET", "/api/search?q=x", ROUTER("/es")));
    expect(res.status).toBe(200);
  });

  it("sin Sec-Fetch-Dest o sin Referer no se decide nada", async () => {
    expect((await middleware(req("GET", "/es/settings", { ...SESSION, referer: "https://kultura.test/es" }))).status).toBe(200);
    expect((await middleware(req("GET", "/es/settings", { ...SESSION, "sec-fetch-dest": "empty" }))).status).toBe(200);
  });
});

describe("revisión #47 — rankings inexistentes fuera de la caché ISR", () => {
  it.each(["/es/best/movie/abc", "/es/best/book", "/en/best/game/1999", "/es/best/tv/2026/x"])(
    "%s → reescrita a la 404 dinámica del idioma, con nonce y sin caché",
    async (path) => {
      const res = await middleware(req("GET", path, SESSION));
      const locale = path.split("/")[1];
      expect(new URL(res.headers.get("x-middleware-rewrite") ?? "").pathname).toBe(`/${locale}/no-existe`);
      expect(res.headers.get("content-security-policy")).toMatch(/'nonce-/);
      expect(forwarded(res, "content-security-policy")).toMatch(/'nonce-/);
      expect(res.headers.get("cache-control")).toBe("private, no-store");
      expect(getUser).not.toHaveBeenCalled();
    },
  );

  it("los rankings que existen siguen saliendo del CDN", async () => {
    const year = new Date().getFullYear();
    const res = await middleware(req("GET", `/es/best/movie/${year}`));
    expect(res.headers.get("x-middleware-rewrite")).toBeNull();
    expect(res.headers.get("content-security-policy")).toBeNull();
  });
});

describe("FICHA_ISR — ficha cacheable para visitantes sin sesión", () => {
  const ROUTER = (from: string, extra: Record<string, string> = {}) => ({
    ...extra,
    "sec-fetch-dest": "empty",
    referer: `https://kultura.test${from}`,
  });
  const rewrite = (res: Response) => {
    const target = res.headers.get("x-middleware-rewrite");
    return target ? new URL(target).pathname : null;
  };

  beforeEach(() => {
    vi.stubEnv("FICHA_ISR", "1");
    return () => {
      vi.unstubAllEnvs();
    };
  });

  it.each(["/es/media/movie/603", "/en/media/manga/abc-123", "/es/media/book/OL1W"])(
    "%s sin sesión → copia cacheable, CSP fija, sin nonce, sin cookies ni sesión",
    async (path) => {
      const res = await middleware(req("GET", path));
      const [, locale, , type, id] = path.split("/");
      expect(rewrite(res)).toBe(`/${locale}/media-anonima/${type}/${id}`);
      const csp = res.headers.get("content-security-policy") ?? "";
      expect(csp).toMatch(/script-src 'self' 'unsafe-inline'/);
      expect(csp).not.toMatch(/'nonce-/);
      expect(forwarded(res, "content-security-policy")).toBeNull();
      expect(forwarded(res, "x-nonce")).toBeNull();
      expect(res.headers.get("set-cookie")).toBeNull();
      expect(getUser).not.toHaveBeenCalled();
    },
  );

  it("HEAD también; otros métodos no", async () => {
    expect(rewrite(await middleware(req("HEAD", "/es/media/movie/603")))).toBe("/es/media-anonima/movie/603");
    expect(rewrite(await middleware(req("POST", "/es/media/movie/603")))).toBeNull();
  });

  it("con sesión: la ficha de siempre, con nonce", async () => {
    const res = await middleware(req("GET", "/es/media/movie/603", SESSION));
    expect(rewrite(res)).toBeNull();
    expect(res.headers.get("content-security-policy")).toMatch(/'nonce-/);
    expect(getUser).toHaveBeenCalledTimes(1);
  });

  it("con la cookie de prueba de «Sala»: la ficha de siempre, con nonce", async () => {
    const res = await middleware(req("GET", "/es/media/movie/603", { cookie: "kultura_sala_prueba=1" }));
    expect(rewrite(res)).toBeNull();
    expect(res.headers.get("content-security-policy")).toMatch(/'nonce-/);
  });

  it("con la bandera apagada (0 o vacía): nada cambia", async () => {
    for (const value of ["0", ""]) {
      vi.stubEnv("FICHA_ISR", value);
      const res = await middleware(req("GET", "/es/media/movie/603"));
      expect(rewrite(res)).toBeNull();
      expect(res.headers.get("content-security-policy")).toMatch(/'nonce-/);
    }
  });

  it("lo que no es una ficha no se toca (tipos desconocidos, subrutas)", async () => {
    for (const path of ["/es/media/podcast/1", "/es/media/movie/603/extra", "/es/media/movie"]) {
      expect(rewrite(await middleware(req("GET", path)))).toBeNull();
    }
  });

  it.each(["/es/media-anonima/movie/603", "/en/media-anonima", "/es/media-anonima/x"])(
    "%s por su nombre → 404 dinámica, con o sin bandera",
    async (path) => {
      for (const value of ["1", "0"]) {
        vi.stubEnv("FICHA_ISR", value);
        const res = await middleware(req("GET", path));
        expect(rewrite(res)).toBe(`/${path.split("/")[1]}/no-existe`);
        expect(res.headers.get("cache-control")).toBe("private, no-store");
      }
    },
  );

  it("el router desde la ficha cacheable hacia una página con nonce → 409 (recarga el documento)", async () => {
    for (const to of ["/es/u/benevi", "/es/login", "/es/discover"]) {
      const res = await middleware(req("GET", to, ROUTER("/es/media/movie/603")));
      expect(res.status).toBe(409);
      expect(res.headers.get("cache-control")).toBe("no-store");
    }
  });

  it("de ficha a ficha sin sesión, el router navega (las dos con la CSP fija)", async () => {
    const res = await middleware(req("GET", "/es/media/tv/1399", ROUTER("/es/media/movie/603")));
    expect(res.status).toBe(200);
    expect(rewrite(res)).toBe("/es/media-anonima/tv/1399");
  });

  it("con sesión o con la bandera apagada, el router navega desde la ficha como siempre", async () => {
    const withSession = await middleware(req("GET", "/es/settings", ROUTER("/es/media/movie/603", SESSION)));
    expect(withSession.status).toBe(200);
    vi.stubEnv("FICHA_ISR", "0");
    const flagOff = await middleware(req("GET", "/es/u/benevi", ROUTER("/es/media/movie/603")));
    expect(flagOff.status).toBe(200);
  });
});

describe("cupo de CPU — tarjetas para compartir sin el trabajo del middleware", () => {
  const year = new Date().getFullYear();
  const CARDS = [
    "/es/opengraph-image/card",
    "/en/login/opengraph-image/card",
    `/es/best/anime/${year}/opengraph-image`,
    "/es/u/ana/opengraph-image/profile",
    "/en/u/ana/l/l1/opengraph-image",
    "/es/u/ana/r/movie/603/opengraph-image",
    "/es/u/ana/r/movie/603/card/firma",
  ];

  it.each(CARDS)("%s: ni sesión, ni idioma, ni CSP, ni Set-Cookie (la CDN puede guardarla)", async (path) => {
    const res = await middleware(req("GET", path, SESSION));
    expect(res.headers.get("x-middleware-next")).toBe("1");
    expect(res.headers.get("set-cookie")).toBeNull();
    expect(res.headers.get("content-security-policy")).toBeNull();
    expect(forwarded(res, "x-next-intl-locale")).toBeNull();
    expect(getUser).not.toHaveBeenCalled();
  });

  it("una ruta inventada no se salta nada: la 404 sigue con nonce", async () => {
    for (const path of ["/es/media/movie/603/opengraph-image", "/es/opengraph-image-x/y/z", "/es/best/movie/1999/opengraph-image"]) {
      const res = await middleware(req("GET", path, SESSION));
      expect(res.headers.get("content-security-policy")).toMatch(/'nonce-/);
    }
  });

  it("solo GET: cualquier otro método pasa por el middleware entero", async () => {
    const res = await middleware(req("POST", "/es/opengraph-image/card", SESSION));
    expect(getUser).toHaveBeenCalledTimes(1);
    expect(res.headers.get("content-security-policy")).toMatch(/'nonce-/);
  });
});
