/**
 * Supabase simulado para la red de seguridad de accesibilidad (ACC-18).
 *
 * Servidor HTTP en localhost que responde lo justo de Auth (`/auth/v1/user`,
 * `/auth/v1/token`) y de PostgREST (`/rest/v1/<tabla>`, `/rest/v1/rpc/<fn>`)
 * con los datos de `fixtures.cjs`. Entiende filtros `eq`/`in`/`is`, `limit`,
 * `order` (solo lo ignora), recursos embebidos (`users(...)`,
 * `alias:tabla!fk(...)`, `tabla(count)`), con filtros, `order` y `limit` sobre un
 * embebido a cualquier profundidad (`conversations.messages.limit=1`), el
 * `order` de primer nivel por una columna embebida (`order=conversations(col).desc`),
 * `.single()`/`.maybeSingle()` y `count`. Las
 * escrituras responden 201/204 sin cambiar nada: las pruebas son de lectura.
 *
 * Uso: `node tests/e2e/a11y/mock-supabase.cjs` (puerto MOCK_SUPABASE_PORT,
 * 54329 por defecto). Lo arranca `playwright.a11y.config.ts`.
 */
const http = require("node:http");
const { tables, user, USER_ID, CONVERSATION_LEFT_ID, CONVERSATION_EMPTY_ID } = require("./fixtures.cjs");

/**
 * Fase 8.5 G0c: salir de un grupo borra la fila de `group_members`. Así se ve
 * que /groups pinta la lista nueva tras salir. G6: también tienen efecto
 * editar (`PATCH groups`), borrar el grupo (`DELETE groups`) y quitar un veto
 * (`DELETE group_bans`). Av0a: marcar avisos como leídos (`PATCH
 * notifications`), para ver la campana a cero. Son las únicas escrituras con efecto. `POST
 * /__test/reset` deja esas tablas como al arrancar: los specs que escriben de
 * verdad lo llaman antes y después.
 */
// En0a: `account_state` también, para quitar la aceptación de alguien (DELETE).
const WRITABLE = ["group_members", "group_bans", "groups", "notifications", "account_state"];
const initial = Object.fromEntries(WRITABLE.map((t) => [t, (tables[t] ?? []).map((r) => ({ ...r }))]));
const { TOKENS, PEOPLE, session } = require("./session.cjs");
const { calendarLibraryFails } = require("./calendar-fixtures.cjs");

const PORT = Number(process.env.MOCK_SUPABASE_PORT || 54329);

/**
 * Av0d: tablas cuya lectura falla (500) para ver los estados de error que se
 * pintan en el servidor, donde `page.route` no llega. `POST /__test/fail`
 * con `{"table":"notifications"}` la añade; `POST /__test/insert` con
 * `{"table","row"}` añade una fila a una tabla de WRITABLE. `/__test/reset`
 * deshace las dos cosas.
 */
const failing = new Set();

// ── PostgREST mínimo ────────────────────────────────────────────────────────

/** Divide por comas de primer nivel (fuera de paréntesis). */
function splitTop(str) {
  const out = [];
  let depth = 0;
  let cur = "";
  for (const ch of str) {
    if (ch === "(") depth++;
    if (ch === ")") depth--;
    if (ch === "," && depth === 0) {
      out.push(cur);
      cur = "";
    } else cur += ch;
  }
  if (cur) out.push(cur);
  return out.map((s) => s.trim()).filter(Boolean);
}

/** `alias:tabla!pista(sub)` → { alias, table, hint, sub } | null si es columna. */
function parseEmbed(item) {
  const m = item.match(/^(?:([\w]+):)?([\w]+)(?:!([\w]+))?(?:!inner)?\((.*)\)$/s);
  if (!m) return null;
  const [, alias, table, hint, sub] = m;
  return { alias: alias || table, table, hint: hint && hint !== "inner" ? hint : null, sub };
}

const singular = (t) => (t.endsWith("s") ? t.slice(0, -1) : t);

/**
 * Claves ajenas cuya tabla no sale de su nombre (`owner:owner_id(...)`,
 * `requester:requester_id(...)` de las amistades, `blocked:blocked_id(...)`
 * de los bloqueos → `users`). Sin las de amistades y bloqueos, `/friends`
 * recibía las filas sin persona y no pintaba ninguna (fase 8.5 AM0a).
 */
const FK_TABLES = {
  owner_id: "users",
  requester_id: "users",
  receiver_id: "users",
  blocker_id: "users",
  blocked_id: "users",
};

function embed(row, parentTable, spec, path = "") {
  const childPath = path ? `${path}.${spec.alias}` : spec.alias;
  // `alias:columna_id(...)` (PostgREST embebe por la clave ajena): la tabla sale
  // de la columna (`user_id` → `users`, `media_id` → `media`).
  // Claves cuyo nombre no es el de su tabla (`owner:owner_id(...)` → `users`).
  if (!tables[spec.table] && FK_TABLES[spec.table]) {
    spec = { ...spec, hint: spec.table, table: FK_TABLES[spec.table] };
  } else if (!tables[spec.table] && spec.table.endsWith("_id")) {
    const base = spec.table.slice(0, -3);
    spec = { ...spec, hint: spec.table, table: tables[`${base}s`] ? `${base}s` : base };
  }
  const related = tables[spec.table] ?? [];
  const cols = Object.keys(row);
  // Muchos a uno: una columna del padre apunta al id del embebido.
  let fkCol =
    (spec.hint && (cols.find((c) => spec.hint === c) || cols.find((c) => spec.hint.includes(c)))) ||
    cols.find((c) => c === `${singular(spec.table)}_id`) ||
    // `messages.users(...)`: PostgREST embebe por `sender_id` (fase 8.5 C4).
    (spec.table === "users" && parentTable === "messages" ? "sender_id" : undefined);
  if (fkCol && row[fkCol] !== undefined && fkCol.endsWith("_id")) {
    const target = related.find((r) => r.id === row[fkCol]);
    return target ? project(target, spec.table, spec.sub, childPath) : null;
  }
  // Uno a muchos: filas del embebido que apuntan al padre. Con la pista de la
  // clave (`lists!lists_owner_id_fkey`), la columna sale de ella (`owner_id`);
  // sin pista, `<padre en singular>_id`.
  const prefix = `${spec.table}_`;
  const fromHint = spec.hint && spec.hint.startsWith(prefix) && spec.hint.endsWith("_fkey") ? spec.hint.slice(prefix.length, -5) : null;
  const backCol = fromHint || `${singular(parentTable)}_id`;
  if (row.id !== undefined && related.some((r) => backCol in r)) {
    const filters = embedFilters.get(childPath) ?? [];
    let children = related.filter((r) => r[backCol] === row.id && filters.every(([col, raw]) => matches(r, col, raw)));
    // `tabla(count)`: PostgREST devuelve `[{ count: n }]` (fase 8.5 G1, «Mis grupos»).
    if (spec.sub.trim() === "count") return [{ count: children.length }];
    // `order` y `limit` del embebido (`referencedTable`, fase 8.5 C1: el último
    // mensaje y el otro miembro de cada conversación).
    const opts = embedOptions.get(childPath) ?? {};
    if (opts.order) children = sortRows(children, opts.order, (r, col) => r[col]);
    if (opts.limit) children = children.slice(0, Number(opts.limit));
    return children.map((r) => project(r, spec.table, spec.sub, childPath));
  }
  return null;
}

/**
 * Filtros sobre un embebido (`lists.is_public=eq.true`,
 * `conversations.others.user_id=neq.<id>`): se aplican a sus filas, como
 * PostgREST, por la ruta de alias. Los pone `rest()` en cada petición, igual
 * que `order` y `limit` del embebido (`embedOptions`).
 */
let embedFilters = new Map();
let embedOptions = new Map();

/** `col.desc[.nullslast],col2.asc` → filas ordenadas (texto e ISO comparan bien). */
function sortRows(rows, order, get) {
  const keys = order.split(",").map((part) => {
    const [col, dir] = part.split(".");
    return { col, desc: dir === "desc" };
  });
  return rows.slice().sort((a, b) => {
    for (const { col, desc } of keys) {
      const x = get(a, col);
      const y = get(b, col);
      if (x === y) continue;
      if (x == null) return 1;
      if (y == null) return -1;
      return (String(x) < String(y) ? -1 : 1) * (desc ? -1 : 1);
    }
    return 0;
  });
}

function project(row, table, select, path = "") {
  if (!select || select === "*") return { ...row };
  const out = {};
  for (const item of splitTop(select)) {
    const spec = parseEmbed(item);
    if (spec) {
      out[spec.alias] = embed(row, table, spec, path);
      continue;
    }
    if (item === "*") {
      Object.assign(out, row);
      continue;
    }
    const [aliasOrCol, col] = item.split(":");
    const name = (col ?? aliasOrCol).split("::")[0];
    out[col ? aliasOrCol : name] = row[name] ?? null;
  }
  return out;
}

function matches(row, key, raw) {
  if (key.includes(".")) return true; // filtro sobre un embebido: se ignora
  const value = row[key];
  const [op, ...rest] = raw.split(".");
  const arg = rest.join(".");
  switch (op) {
    case "eq":
      return String(value) === arg;
    case "neq":
      return String(value) !== arg;
    // Fechas ISO y números: comparar como texto basta (G4, «Ver anteriores»).
    case "lt":
      return String(value) < arg;
    case "gt":
      return String(value) > arg;
    case "in":
      return arg.replace(/^\(|\)$/g, "").split(",").map((s) => s.replace(/^"|"$/g, "")).includes(String(value));
    case "is":
      return arg === "null" ? value == null : String(value) === arg;
    case "not":
      return true;
    case "ilike":
    case "like": {
      const re = new RegExp("^" + arg.replace(/[%*]/g, ".*") + "$", "i");
      return re.test(String(value ?? ""));
    }
    default:
      return true;
  }
}

const RESERVED = new Set(["select", "order", "limit", "offset", "or", "and", "on_conflict", "columns"]);

/**
 * `or=(…)` y `and(…)` de PostgREST, con condiciones `col.op.valor` dentro
 * (`.or('and(requester_id.eq.A,receiver_id.eq.B),and(…)')` de las amistades).
 * Sin esto el filtro se ignoraba y cualquiera salía como amigo del usuario de
 * prueba (fase 8.5 P2). Una condición sobre un embebido sigue sin filtrar.
 */
function logic(row, expr) {
  const m = expr.match(/^(and|or)\((.*)\)$/s);
  if (!m) {
    const dot = expr.indexOf(".");
    return dot < 0 ? true : matches(row, expr.slice(0, dot), expr.slice(dot + 1));
  }
  const parts = splitTop(m[2]);
  return m[1] === "and" ? parts.every((p) => logic(row, p)) : parts.some((p) => logic(row, p));
}

/**
 * `has_block_with(p_other)`: ¿hay un bloqueo entre quien mira (siempre el
 * usuario de prueba) y `p_other`, en cualquier sentido? Como la función de
 * la base: no dice quién bloqueó.
 */
function hasBlockWith(other) {
  return (tables.blocks ?? []).some(
    (b) => (b.blocker_id === USER_ID && b.blocked_id === other) || (b.blocker_id === other && b.blocked_id === USER_ID)
  );
}

/**
 * `discover_groups` (fase 8.5 G2): como la función de la base, sobre las
 * fixtures. Grupos públicos, con su número de miembros y si quien mira (el
 * usuario de prueba) es miembro; filtra por nombre, pertenencia y tamaño;
 * ordena por miembros y pagina.
 */
function discoverGroups(args) {
  const q = String(args.p_q ?? "").toLowerCase();
  const scope = args.p_scope ?? "all";
  const size = args.p_size ?? "all";
  const limit = Math.min(Math.max(Number(args.p_limit ?? 50), 1), 50);
  const offset = Math.max(Number(args.p_offset ?? 0), 0);
  return (tables.groups ?? [])
    .filter((g) => g.is_public && (!q || g.name.toLowerCase().includes(q)))
    .map((g) => {
      const members = tables.group_members.filter((m) => m.group_id === g.id);
      const { is_public: _p, ...row } = g;
      return { ...row, member_count: members.length, is_member: members.some((m) => m.user_id === USER_ID) };
    })
    .filter((g) => scope === "all" || (scope === "joined" ? g.is_member : !g.is_member))
    .filter(
      (g) =>
        size === "all" ||
        (size === "small" && g.member_count >= 1 && g.member_count <= 10) ||
        (size === "medium" && g.member_count >= 11 && g.member_count <= 50) ||
        (size === "large" && g.member_count > 50)
    )
    .sort((a, b) => b.member_count - a.member_count || a.id.localeCompare(b.id))
    .slice(offset, offset + limit);
}

function rest(req, res, url, reqBody) {
  const [, , , name, fn] = url.pathname.split("/"); // /rest/v1/<tabla> | /rest/v1/rpc/<fn>
  // Fase 8.5 Cal1: la biblioteca de `cal_fallo` no se puede leer (error total del calendario).
  if (calendarLibraryFails(name, url)) return send(res, 500, { message: "simulado: fallo al leer la biblioteca" });
  const prefer = req.headers.prefer || "";
  const wantsObject = (req.headers.accept || "").includes("vnd.pgrst.object");

  if (name === "rpc") {
    let args = {};
    try {
      args = reqBody ? JSON.parse(reqBody) : {};
    } catch {
      args = {};
    }
    const rpc = {
      can_read_library: () => true,
      // Fase 8.5 C5: no se puede escribir donde el otro salió (marta) ni
      // donde hay un bloqueo (bruno), como en la base.
      can_send_message: () => ![CONVERSATION_LEFT_ID, CONVERSATION_EMPTY_ID].includes(args.p_conversation_id),
      deletion_preview: () => ({ groups: [{ name: "Club de cine", successor: null }], lists: [] }),
      has_block_with: () => hasBlockWith(args.p_other),
      discover_groups: () => discoverGroups(args),
    };
    return send(res, 200, fn in rpc ? rpc[fn]() : null);
  }

  if ((req.method === "DELETE" || req.method === "PATCH") && WRITABLE.includes(name)) {
    const filters = [...url.searchParams].filter(([key]) => !RESERVED.has(key));
    const hit = (r) => filters.every(([key, raw]) => matches(r, key, raw));
    let changed;
    if (req.method === "DELETE") {
      changed = tables[name].filter(hit);
      tables[name] = tables[name].filter((r) => !hit(r));
    } else {
      let patch = {};
      try {
        patch = reqBody ? JSON.parse(reqBody) : {};
      } catch {
        patch = {};
      }
      tables[name] = tables[name].map((r) => (hit(r) ? { ...r, ...patch } : r));
      changed = tables[name].filter(hit);
    }
    if (!prefer.includes("return=representation")) return send(res, 204, null);
    const select = url.searchParams.get("select") || "*";
    const out = changed.map((r) => project(r, name, select));
    if (wantsObject) return out.length === 1 ? send(res, 200, out[0]) : send(res, 406, { code: "PGRST116", message: "not one row" });
    return send(res, 200, out);
  }

  // Upsert (`resolution=merge-duplicates` + `on_conflict`) en una tabla de
  // WRITABLE: mezcla o añade la fila. Lo usa la aceptación de términos (En0a),
  // para que tras marcar la casilla el layout la encuentre.
  if (req.method === "POST" && WRITABLE.includes(name) && prefer.includes("resolution=merge-duplicates")) {
    const keys = (url.searchParams.get("on_conflict") || "id").split(",");
    let body = [];
    try {
      body = reqBody ? JSON.parse(reqBody) : [];
    } catch {
      body = [];
    }
    for (const row of Array.isArray(body) ? body : [body]) {
      const i = tables[name].findIndex((r) => keys.every((k) => r[k] === row[k]));
      if (i >= 0) tables[name][i] = { ...tables[name][i], ...row };
      else tables[name].push({ ...row });
    }
    if (prefer.includes("return=representation")) return send(res, 201, wantsObject ? {} : []);
    return send(res, 201, null);
  }

  if (req.method !== "GET" && req.method !== "HEAD") {
    // Escrituras: éxito sin efecto. Con `return=representation`, filas vacías.
    if (prefer.includes("return=representation")) return send(res, 201, wantsObject ? {} : []);
    return send(res, req.method === "POST" ? 201 : 204, null);
  }

  let rows = (tables[name] ?? []).slice();
  embedFilters = new Map();
  embedOptions = new Map();
  for (const [key, raw] of url.searchParams) {
    if (RESERVED.has(key)) continue;
    const dot = key.lastIndexOf(".");
    if (dot > 0) {
      const path = key.slice(0, dot);
      const last = key.slice(dot + 1);
      if (last === "order" || last === "limit") {
        embedOptions.set(path, { ...(embedOptions.get(path) ?? {}), [last]: raw });
        continue;
      }
      embedFilters.set(path, [...(embedFilters.get(path) ?? []), [last, raw]]);
    }
    rows = rows.filter((r) => matches(r, key, raw));
  }
  for (const key of ["or", "and"]) {
    const raw = url.searchParams.get(key);
    if (raw) rows = rows.filter((r) => logic(r, `${key}${raw}`));
  }
  // `order=col.desc,col2.desc` de primer nivel (fase 8.5 C4: mensajes por
  // `created_at` e `id`, para el cursor de «Ver anteriores»).
  for (const raw of url.searchParams.getAll("order")) {
    if (!raw.includes("(")) rows = sortRows(rows, raw, (r, col) => r[col]);
  }
  const total = rows.length;
  const limit = Number(url.searchParams.get("limit") || 0);
  const offset = Number(url.searchParams.get("offset") || 0);
  if (offset) rows = rows.slice(offset);
  if (limit) rows = rows.slice(0, limit);
  const select = url.searchParams.get("select") || "*";
  let body = rows.map((r) => project(r, name, select));
  // `order=tabla(col).desc`: por una columna de un embebido de primer nivel
  // (fase 8.5 C1, conversaciones por su último mensaje).
  const byEmbed = (url.searchParams.get("order") || "").match(/^(\w+)\((\w+)\)\.(asc|desc)/);
  if (byEmbed) body = sortRows(body, `${byEmbed[2]}.${byEmbed[3]}`, (r, col) => r[byEmbed[1]]?.[col]);

  const headers = {};
  if (prefer.includes("count=")) {
    headers["content-range"] = total ? `${offset}-${offset + body.length - 1}/${total}` : `*/0`;
  }
  if (req.method === "HEAD") return send(res, 200, null, headers);
  if (wantsObject) {
    if (body.length !== 1) {
      return send(res, 406, {
        code: "PGRST116",
        details: `The result contains ${body.length} rows`,
        hint: null,
        message: "JSON object requested, multiple (or no) rows returned",
      });
    }
    return send(res, 200, body[0], headers);
  }
  return send(res, 200, body, headers);
}

// ── Auth mínima ─────────────────────────────────────────────────────────────

const authUser = {
  id: USER_ID,
  aud: "authenticated",
  role: "authenticated",
  email: user.email,
  email_confirmed_at: user.created_at,
  app_metadata: { provider: "email", providers: ["email"] },
  user_metadata: { username: user.username },
  identities: [],
  created_at: user.created_at,
  updated_at: user.created_at,
};

/** La persona de cada sesión (fase 8.5 Cal1: también las del calendario). */
function authUserFor(id) {
  if (id === USER_ID) return authUser;
  const p = PEOPLE.get(id);
  return {
    ...authUser,
    id,
    email: p.email,
    user_metadata: { username: p.username },
  };
}

function auth(req, res, url, body) {
  const bearer = (req.headers.authorization || "").replace(/^Bearer\s+/i, "");
  if (url.pathname === "/auth/v1/user") {
    const id = TOKENS.get(bearer);
    if (!id) {
      return send(res, 401, { code: 401, error_code: "bad_jwt", msg: "invalid JWT" });
    }
    return send(res, 200, authUserFor(id));
  }
  if (url.pathname === "/auth/v1/token") {
    // Renovar la sesión devuelve a la misma persona (su `refresh_token` lleva el id).
    let refresh = "";
    try {
      refresh = JSON.parse(body || "{}").refresh_token || "";
    } catch {
      refresh = "";
    }
    const id = PEOPLE.has(refresh.replace(/^a11y-refresh-/, "")) ? refresh.replace(/^a11y-refresh-/, "") : USER_ID;
    return send(res, 200, { ...session(id), user: authUserFor(id) });
  }
  if (url.pathname === "/auth/v1/logout") return send(res, 204, null);
  return send(res, 404, { msg: "not found" });
}

// ── Servidor ────────────────────────────────────────────────────────────────

function send(res, status, body, headers = {}) {
  res.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "access-control-allow-origin": "*",
    "access-control-allow-headers": "*",
    "access-control-allow-methods": "GET,POST,PATCH,PUT,DELETE,HEAD,OPTIONS",
    "access-control-expose-headers": "content-range",
    ...headers,
  });
  res.end(body === null || status === 204 ? undefined : JSON.stringify(body));
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url, `http://localhost:${PORT}`);
  if (req.method === "OPTIONS") return send(res, 204, null);
  if (url.pathname === "/health") return send(res, 200, { ok: true });
  if (url.pathname === "/__test/reset" && req.method === "POST") {
    for (const t of WRITABLE) tables[t] = initial[t].map((r) => ({ ...r }));
    failing.clear();
    return send(res, 204, null);
  }
  // El cuerpo solo lo usan los argumentos de las RPC (`has_block_with`); el
  // de las escrituras no se usa, pero hay que consumirlo.
  let body = "";
  req.setEncoding("utf8");
  req.on("data", (chunk) => {
    body += chunk;
  });
  req.on("end", () => {
    try {
      if (url.pathname.startsWith("/auth/v1/")) return auth(req, res, url, body);
      if (url.pathname === "/__test/fail" && req.method === "POST") {
        const { table } = JSON.parse(body);
        if (typeof table !== "string") return send(res, 400, { message: "falta table" });
        failing.add(table);
        return send(res, 204, null);
      }
      if (url.pathname === "/__test/insert" && req.method === "POST") {
        const { table, row } = JSON.parse(body);
        if (!WRITABLE.includes(table) || !row) return send(res, 400, { message: "tabla no escribible o sin row" });
        tables[table].push(row);
        return send(res, 204, null);
      }
      if (req.method === "GET" && failing.has(url.pathname.slice("/rest/v1/".length))) {
        return send(res, 500, { code: "XX000", message: "fallo simulado" });
      }
      if (url.pathname.startsWith("/rest/v1/")) return rest(req, res, url, body);
      return send(res, 404, { msg: "not found" });
    } catch (err) {
      send(res, 500, { message: String(err) });
    }
  });
});
// Realtime (websocket) no se simula: se corta y el cliente reintenta.
server.on("upgrade", (_req, socket) => socket.destroy());
server.listen(PORT, () => {
  console.log(`mock-supabase en http://localhost:${PORT}`);
});
