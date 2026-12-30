/* ============================================================
 * KULTURA — Service worker (MOV-2 con la corrección de VERIF-B, D-02)
 *
 * Qué hace y, sobre todo, qué NO hace:
 *  - `/_next/static/**` (JS, CSS y fuentes con hash en el nombre, inmutables):
 *    cache-first. Es lo único que se guarda de la red.
 *  - Navegaciones (HTML): SIEMPRE a la red. Nunca se guarda una página: la
 *    CSP lleva un nonce por petición y el HTML con sesión es de cada usuario.
 *    Si la red falla, se responde con `/{locale}/offline`, precacheada al
 *    instalar con sus estáticos (es la única página guardada, sin datos de
 *    nadie) y refrescada como mucho una vez al día.
 *  - `/api/*`, otros orígenes, métodos que no son GET, imágenes, RSC de Next:
 *    ni se tocan (el navegador hace lo de siempre).
 *
 * Versión y limpieza: al cambiar `VERSION` se crean cachés nuevas y `activate`
 * borra todas las `kultura-*` que no sean las actuales. Los estáticos con
 * hash se acumulan entre despliegues sin cambiar `VERSION`, así que su caché
 * se recorta a `MAX_STATIC_ENTRIES` (se van las más antiguas).
 *
 * Interruptor de emergencia: `NEXT_PUBLIC_PWA_SW=0` en Vercel (y redeploy).
 * Actúa por dos vías, para que llegue también a quien no vuelve a la zona con
 * sesión (donde se registra el worker):
 *  1. El cliente lo des-registra y borra las cachés `kultura-*`
 *     (`src/components/pwa/sw-register.ts`).
 *  2. El propio worker consulta `/sw-config.json` (`src/app/sw-config.json/
 *     route.ts`) al activarse y, como mucho cada `CONFIG_CHECK_MS`, tras una
 *     navegación con red en CUALQUIER página que controle (también la
 *     portada o un ranking). Si dice `{"enabled": false}`, borra sus cachés
 *     y se da de baja (`self.registration.unregister()`). Sin red o con una
 *     respuesta rara no hace nada.
 *
 * Notificaciones push (F-33, MOV-10). No tocan la caché ni el enrutado:
 *  - `push`: el servidor (`/api/push/dispatch`) manda un JSON cifrado
 *    {v, title, body, url, tag, lang}; se enseña SIEMPRE un aviso (Chrome
 *    retira el permiso si un push no muestra nada), con textos de reserva si
 *    llega vacío o roto. Los textos van recortados y en texto plano.
 *  - `notificationclick`: abre (o enfoca) SOLO una URL del propio origen;
 *    cualquier otra cosa (otro dominio, `javascript:`, basura) lleva a `/`.
 *  - `pushsubscriptionchange`: si el navegador renueva la suscripción, se da
 *    de alta la nueva en `/api/push/subscribe` con la sesión de la cookie y
 *    se sustituye la vieja (`replaces`).
 *  - El interruptor de arriba también vale aquí: al darse de baja el worker,
 *    el navegador borra su suscripción push.
 *
 * Las funciones de enrutado son declaraciones de primer nivel y sin estado
 * para que `tests/unit/pwa/sw.test.ts` las pruebe ejecutando ESTE archivo
 * (y `tests/unit/push/sw-push.test.ts`, las de push).
 * ============================================================ */

const VERSION = "v109";
const CACHE_PREFIX = "kultura-";
const STATIC_CACHE = CACHE_PREFIX + "static-" + VERSION;
const OFFLINE_CACHE = CACHE_PREFIX + "offline-" + VERSION;
const CURRENT_CACHES = [STATIC_CACHE, OFFLINE_CACHE];
const MAX_STATIC_ENTRIES = 200;
/** La página offline se refresca como mucho una vez al día. */
const OFFLINE_MAX_AGE_MS = 24 * 60 * 60 * 1000;
/** Cada cuánto se consulta, como mucho, si el worker sigue activado. */
const CONFIG_CHECK_MS = 60 * 60 * 1000;
const CONFIG_URL = "/sw-config.json";

const LOCALES = ["es", "en"];
const DEFAULT_LOCALE = "es";
const OFFLINE_PATHS = LOCALES.map(function (l) { return "/" + l + "/offline"; });

/**
 * Qué hacer con una petición: "static" (cache-first), "navigate" (red con
 * respaldo offline) o "bypass" (no se llama a `respondWith`).
 */
function routeRequest(request, origin) {
  if (request.method !== "GET") return "bypass";
  let url;
  try {
    url = new URL(request.url);
  } catch (e) {
    return "bypass";
  }
  if (url.origin !== origin) return "bypass";
  if (url.pathname === "/api" || url.pathname.indexOf("/api/") === 0) return "bypass";
  // DevTools puede lanzar esta combinación, que `fetch` rechaza.
  if (request.cache === "only-if-cached" && request.mode !== "same-origin") return "bypass";
  if (request.mode === "navigate") return "navigate";
  if (url.pathname.indexOf("/_next/static/") === 0) return "static";
  return "bypass";
}

/** Página offline del idioma de la URL (por defecto, español). */
function offlinePathFor(pathname) {
  const first = String(pathname || "").split("/")[1];
  const locale = LOCALES.indexOf(first) >= 0 ? first : DEFAULT_LOCALE;
  return "/" + locale + "/offline";
}

/**
 * Solo se guarda una respuesta propia, completa y sin redirección (una
 * redirigida no puede servir a una navegación y una 206 es un trozo).
 */
function isCacheable(response) {
  return Boolean(
    response &&
      response.status === 200 &&
      response.type === "basic" &&
      !response.redirected
  );
}

/** Cachés de KULTURA de versiones anteriores (las ajenas no se tocan). */
function staleCacheNames(names) {
  return names.filter(function (name) {
    return name.indexOf(CACHE_PREFIX) === 0 && CURRENT_CACHES.indexOf(name) < 0;
  });
}

/**
 * Estáticos que necesita la página offline para pintarse e hidratarse sin red
 * (scripts, hojas, fuentes). Se sacan de su HTML: de los `src`/`href`
 * (`/_next/static/…`) y de la carga RSC, donde Next los nombra sin la barra
 * inicial (`"static/chunks/app/%5Blocale%5D/offline/page-….js"`). Si falta
 * uno, React no hidrata y se ve la pantalla de error en lugar del aviso.
 */
function extractStaticAssets(html) {
  const found = String(html || "").match(/static\/(?:chunks|css|media)\/[A-Za-z0-9._~\-\/%()@+\[\]]+/g) || [];
  const unique = [];
  for (let i = 0; i < found.length; i++) {
    const path = "/_next/" + found[i].replace(/\\+$/, "");
    if (!/\.(?:js|css|woff2?|ttf|otf)$/.test(path)) continue;
    if (unique.indexOf(path) < 0) unique.push(path);
  }
  return unique;
}

/**
 * Fuentes latinas que pide una hoja (`url(/_next/static/media/…-latin-…woff2)`):
 * las de «Sala» no se precargan desde el HTML y sin red no llegarían. Solo las
 * latinas: es y en no necesitan más, y las CJK son más de cien trozos.
 */
function extractCssFonts(css) {
  const found = String(css || "").match(/\/_next\/static\/media\/[A-Za-z0-9._\-]+\.woff2/g) || [];
  return found.filter(function (path, i) {
    return found.indexOf(path) === i && path.indexOf("-latin-") >= 0 && path.indexOf("-latin-ext-") < 0;
  });
}

/** Respuesta mínima si ni siquiera la página offline está guardada. */
function fallbackOfflineResponse(locale) {
  const en = locale === "en";
  const html =
    '<!doctype html><html lang="' + (en ? "en" : "es") + '"><head><meta charset="utf-8">' +
    '<meta name="viewport" content="width=device-width,initial-scale=1"><title>KULTURA</title></head>' +
    '<body style="margin:0;min-height:100vh;display:grid;place-items:center;background:#0c0d14;color:#f4f4f6;font-family:system-ui,sans-serif;text-align:center;padding:24px">' +
    "<main><h1>" + (en ? "You're offline" : "Sin conexión") + "</h1><p>" +
    (en ? "Check your connection and try again." : "Comprueba tu conexión y vuelve a intentarlo.") +
    "</p></main></body></html>";
  return new Response(html, {
    status: 503,
    headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" },
  });
}

/** Borra las entradas más antiguas hasta dejar `max`. */
async function trimCache(cache, max) {
  const keys = await cache.keys();
  for (let i = 0; i < keys.length - max; i++) await cache.delete(keys[i]);
}

/**
 * Descarga las páginas offline y sus estáticos y los guarda JUNTOS en
 * `OFFLINE_CACHE` (que no se recorta: si el recorte de `STATIC_CACHE` se
 * llevara un chunk de la página offline, no hidrataría). Primero se descarga
 * todo y luego se escribe: un fallo a medias deja la copia anterior intacta.
 *
 * - `strictAssets: false` (instalación): las páginas son obligatorias (si
 *   falla una, la instalación falla y el navegador lo reintenta en la próxima
 *   visita) y los estáticos, un extra.
 * - `strictAssets: true` (refresco): o todo o nada.
 */
async function precacheOffline(strictAssets) {
  const pages = await Promise.all(
    OFFLINE_PATHS.map(async function (path) {
      const response = await fetch(path, { cache: "reload", credentials: "omit" });
      if (!isCacheable(response)) throw new Error("offline page " + path + ": " + response.status);
      return { path: path, response: response, html: await response.clone().text() };
    })
  );
  const assets = [];
  pages.forEach(function (page) {
    extractStaticAssets(page.html).forEach(function (a) { if (assets.indexOf(a) < 0) assets.push(a); });
  });
  const offline = await caches.open(OFFLINE_CACHE);
  const getAsset = async function (asset) {
    const hit = (await offline.match(asset)) || (await caches.match(asset, { cacheName: STATIC_CACHE }));
    if (hit) return { path: asset, response: hit };
    const response = await fetch(asset);
    if (!isCacheable(response)) throw new Error("asset " + asset + ": " + response.status);
    return { path: asset, response: response };
  };
  const results = await Promise.allSettled(assets.map(getAsset));
  // Segunda vuelta: las fuentes que solo nombran las hojas ya descargadas.
  const fonts = [];
  for (let i = 0; i < results.length; i++) {
    const r = results[i];
    if (r.status !== "fulfilled" || !/\.css$/.test(r.value.path)) continue;
    extractCssFonts(await r.value.response.clone().text()).forEach(function (f) {
      if (assets.indexOf(f) < 0 && fonts.indexOf(f) < 0) fonts.push(f);
    });
  }
  Array.prototype.push.apply(results, await Promise.allSettled(fonts.map(getAsset)));
  if (strictAssets && results.some(function (r) { return r.status !== "fulfilled"; })) {
    throw new Error("offline assets incomplete");
  }
  const entries = pages.concat(
    results.filter(function (r) { return r.status === "fulfilled"; }).map(function (r) { return r.value; })
  );
  for (let i = 0; i < entries.length; i++) await offline.put(entries[i].path, entries[i].response);
  // Fuera lo que ya no usa ninguna página offline (chunks de despliegues viejos).
  const keep = entries.map(function (e) { return e.path; });
  const keys = await offline.keys();
  for (let i = 0; i < keys.length; i++) {
    if (keep.indexOf(new URL(keys[i].url).pathname) < 0) await offline.delete(keys[i]);
  }
}

/** ¿La copia de la página offline tiene más de `OFFLINE_MAX_AGE_MS`? */
function isStale(response, now) {
  if (!response) return true;
  const date = Date.parse(response.headers.get("date") || "");
  return !Number.isFinite(date) || now - date > OFFLINE_MAX_AGE_MS;
}

let refreshing = null;

/**
 * Tras una navegación con red, si la página offline guardada es de hace más
 * de un día, se vuelve a descargar (textos y chunks del despliegue actual).
 * Uno a la vez; si falla, se queda la de antes.
 */
function refreshOfflineIfStale(now) {
  if (refreshing) return refreshing;
  refreshing = (async function () {
    const cached = await caches.match(OFFLINE_PATHS[0], { cacheName: OFFLINE_CACHE });
    if (isStale(cached, now)) await precacheOffline(true);
  })()
    .catch(function () {})
    .then(function () { refreshing = null; });
  return refreshing;
}

/** ¿La configuración servida pide retirar el worker? Solo un `false` explícito. */
function isDisabledConfig(config) {
  return Boolean(config && typeof config === "object" && config.enabled === false);
}

/** Baja completa: cachés `kultura-*` fuera y registro anulado. */
async function retire() {
  const names = await caches.keys();
  await Promise.all(
    names
      .filter(function (name) { return name.indexOf(CACHE_PREFIX) === 0; })
      .map(function (name) { return caches.delete(name); })
  );
  await self.registration.unregister();
}

let lastConfigCheck = 0;
let checkingConfig = null;

/**
 * Consulta `/sw-config.json` (sin caché, sin cookies). Devuelve `true` si el
 * worker se ha dado de baja. `force` salta el límite de frecuencia.
 */
function checkConfig(now, force) {
  if (checkingConfig) return checkingConfig;
  if (!force && now - lastConfigCheck < CONFIG_CHECK_MS) return Promise.resolve(false);
  lastConfigCheck = now;
  checkingConfig = (async function () {
    const response = await fetch(CONFIG_URL, { cache: "no-store", credentials: "omit" });
    if (!response.ok) return false;
    if (!isDisabledConfig(await response.json())) return false;
    await retire();
    return true;
  })()
    .catch(function () { return false; })
    .then(function (retired) {
      checkingConfig = null;
      return retired;
    });
  return checkingConfig;
}

async function cacheFirst(request) {
  const cache = await caches.open(STATIC_CACHE);
  const hit = (await cache.match(request)) || (await caches.match(request, { cacheName: OFFLINE_CACHE }));
  if (hit) return hit;
  const response = await fetch(request);
  if (isCacheable(response)) {
    await cache.put(request, response.clone());
    trimCache(cache, MAX_STATIC_ENTRIES).catch(function () {});
  }
  return response;
}

async function networkWithOfflineFallback(event) {
  try {
    const response = await fetch(event.request);
    const now = Date.now();
    event.waitUntil(
      checkConfig(now, false).then(function (retired) {
        return retired ? undefined : refreshOfflineIfStale(now);
      })
    );
    return response;
  } catch (e) {
    const path = offlinePathFor(new URL(event.request.url).pathname);
    const cached = await caches.match(path, { cacheName: OFFLINE_CACHE });
    return cached || fallbackOfflineResponse(path.split("/")[1]);
  }
}

self.addEventListener("install", function (event) {
  event.waitUntil(
    precacheOffline(false).then(function () {
      // No hay HTML guardado que pueda quedar desfasado: el worker nuevo
      // puede tomar el control en cuanto se instala.
      return self.skipWaiting();
    })
  );
});

self.addEventListener("activate", function (event) {
  event.waitUntil(
    (async function () {
      const names = await caches.keys();
      await Promise.all(staleCacheNames(names).map(function (name) { return caches.delete(name); }));
      // Sin "navigation preload" a propósito: con él activo, una navegación
      // que el worker deja pasar (`/api/auth/callback?code=…` de Google) podría
      // salir dos veces a la red y gastar un código de un solo uso.
      await self.clients.claim();
      await checkConfig(Date.now(), true);
    })()
  );
});

self.addEventListener("fetch", function (event) {
  const route = routeRequest(event.request, self.location.origin);
  if (route === "static") event.respondWith(cacheFirst(event.request));
  else if (route === "navigate") event.respondWith(networkWithOfflineFallback(event));
});

/* ── Notificaciones push (F-33) ──────────────────────────────────────── */

const PUSH_ICON = "/icons/icon-192.png";
const PUSH_MAX_TITLE = 80;
const PUSH_MAX_BODY = 240;
const PUSH_SUBSCRIBE_URL = "/api/push/subscribe";

/**
 * Ruta del propio origen a la que puede llevar un aviso. Una URL de otro
 * origen, con otro esquema (`javascript:`, `data:`) o que no se entiende
 * acaba en "/".
 */
function safeTargetUrl(raw, origin) {
  if (typeof raw !== "string" || raw === "") return "/";
  let url;
  try {
    url = new URL(raw, origin);
  } catch (e) {
    return "/";
  }
  if (url.origin !== origin || (url.protocol !== "https:" && url.protocol !== "http:")) return "/";
  return url.pathname + url.search + url.hash;
}

function pushText(value, max) {
  if (typeof value !== "string") return "";
  // eslint-disable-next-line no-control-regex
  const line = value.replace(/[\u0000-\u001f\u007f]+/g, " ").trim();
  return line.length > max ? line.slice(0, max - 1) + "…" : line;
}

/** Textos de reserva si el push llega vacío o roto (no hay acceso a messages/*.json). */
function fallbackPush(lang) {
  const en = lang === "en";
  return { title: "KULTURA", body: en ? "There's something new for you on KULTURA." : "Tienes novedades en KULTURA.", url: "/", tag: "", lang: en ? "en" : "es" };
}

/**
 * Lo que trae el push (`PushMessageData`, o su texto en los tests) →
 * {title, body, url, tag, lang} ya saneado.
 */
function parsePushData(data, origin, defaultLang) {
  const lang = typeof defaultLang === "string" && defaultLang.toLowerCase().indexOf("en") === 0 ? "en" : "es";
  let parsed = null;
  try {
    const text = data == null ? "" : typeof data === "string" ? data : data.text();
    parsed = text ? JSON.parse(text) : null;
  } catch (e) {
    parsed = null;
  }
  if (!parsed || typeof parsed !== "object") return fallbackPush(lang);
  const msgLang = parsed.lang === "en" ? "en" : parsed.lang === "es" ? "es" : lang;
  const fallback = fallbackPush(msgLang);
  return {
    title: pushText(parsed.title, PUSH_MAX_TITLE) || fallback.title,
    body: pushText(parsed.body, PUSH_MAX_BODY) || fallback.body,
    url: safeTargetUrl(parsed.url, origin),
    tag: typeof parsed.tag === "string" && /^[A-Za-z0-9_-]{1,64}$/.test(parsed.tag) ? parsed.tag : "",
    lang: msgLang,
  };
}

/** Opciones de `showNotification` para un aviso ya saneado. */
function notificationOptions(push) {
  const options = { body: push.body, icon: PUSH_ICON, lang: push.lang, data: { url: push.url } };
  if (push.tag) {
    // Un aviso por conversación: el nuevo sustituye al anterior y vuelve a sonar.
    options.tag = push.tag;
    options.renotify = true;
  }
  return options;
}

/** Enfoca una pestaña que ya esté en `path`; si no, lleva allí otra de KULTURA o abre una. */
async function openOrFocus(path) {
  const origin = self.location.origin;
  const target = new URL(path, origin).href;
  const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
  for (let i = 0; i < windows.length; i++) {
    if (windows[i].url === target && typeof windows[i].focus === "function") return windows[i].focus();
  }
  for (let i = 0; i < windows.length; i++) {
    const w = windows[i];
    if (new URL(w.url).origin !== origin || typeof w.navigate !== "function") continue;
    try {
      const moved = await w.navigate(target);
      if (moved) return typeof moved.focus === "function" ? moved.focus() : moved;
    } catch (e) {
      // Pestaña que el worker no controla: se abre una nueva.
    }
  }
  return self.clients.openWindow(target);
}

/** Endpoint y claves de una `PushSubscription` para `/api/push/subscribe`. */
function subscriptionBody(subscription, replaces) {
  const json = subscription.toJSON();
  const body = {
    endpoint: json.endpoint,
    keys: json.keys,
    expirationTime: typeof json.expirationTime === "number" ? json.expirationTime : null,
  };
  if (replaces && replaces !== json.endpoint) body.replaces = replaces;
  return body;
}

async function resubscribe(oldSubscription, newSubscription) {
  let subscription = newSubscription;
  if (!subscription) {
    const key = oldSubscription && oldSubscription.options && oldSubscription.options.applicationServerKey;
    if (!key) return;
    subscription = await self.registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
  }
  await fetch(PUSH_SUBSCRIBE_URL, {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(subscriptionBody(subscription, oldSubscription && oldSubscription.endpoint)),
  });
}

self.addEventListener("push", function (event) {
  const lang = self.navigator && self.navigator.language;
  const push = parsePushData(event.data, self.location.origin, lang);
  event.waitUntil(self.registration.showNotification(push.title, notificationOptions(push)));
});

self.addEventListener("notificationclick", function (event) {
  event.notification.close();
  const data = event.notification.data || {};
  event.waitUntil(openOrFocus(safeTargetUrl(data.url, self.location.origin)));
});

self.addEventListener("pushsubscriptionchange", function (event) {
  event.waitUntil(resubscribe(event.oldSubscription, event.newSubscription).catch(function () {}));
});
