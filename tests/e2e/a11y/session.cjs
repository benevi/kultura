/**
 * Sesión simulada de Supabase para las pantallas con sesión (ACC-18).
 *
 * `@supabase/ssr` lee la sesión de la cookie `sb-<host>-auth-token` con el
 * formato `base64-<JSON en base64url>`; el servidor la valida llamando a
 * `/auth/v1/user`, que `mock-supabase.cjs` acepta solo con este token.
 */
const { USER_ID, user } = require("./fixtures.cjs");
const { CAL_USERS } = require("./calendar-fixtures.cjs");

const b64url = (value) => Buffer.from(value).toString("base64url");

// JWT con forma válida (cabecera.carga.firma). La firma no se comprueba: el
// único que lo valida es el Supabase simulado, comparando el texto.
const EXP = 4102444800; // 2100-01-01

/**
 * Las personas con sesión: `a11y_tester` y, desde la fase 8.5 Cal1, las del
 * calendario (`calendar-fixtures.cjs`), una por estado.
 */
const PEOPLE = new Map([[USER_ID, { email: user.email, username: user.username, created_at: user.created_at }]]);
for (const p of Object.values(CAL_USERS)) {
  PEOPLE.set(p.id, { email: `${p.username}@example.com`, username: p.username, created_at: user.created_at });
}

function tokenFor(id) {
  const p = PEOPLE.get(id);
  return [
    b64url(JSON.stringify({ alg: "HS256", typ: "JWT" })),
    b64url(
      JSON.stringify({
        sub: id,
        aud: "authenticated",
        role: "authenticated",
        email: p.email,
        exp: EXP,
        iat: 1767225600,
        session_id: "a11y-session",
      })
    ),
    b64url("a11y-signature"),
  ].join(".");
}

const ACCESS_TOKEN = tokenFor(USER_ID);
/** Token → id de la persona (lo usa `mock-supabase.cjs` para `/auth/v1/user`). */
const TOKENS = new Map([...PEOPLE.keys()].map((id) => [tokenFor(id), id]));

function session(id = USER_ID) {
  const p = PEOPLE.get(id);
  return {
    access_token: tokenFor(id),
    token_type: "bearer",
    expires_in: EXP - Math.floor(Date.now() / 1000),
    expires_at: EXP,
    refresh_token: id === USER_ID ? "a11y-refresh-token" : `a11y-refresh-${id}`,
    user: {
      id,
      aud: "authenticated",
      role: "authenticated",
      email: p.email,
      app_metadata: { provider: "email", providers: ["email"] },
      user_metadata: { username: p.username },
      created_at: p.created_at,
      // Av0c: el correo semanal solo se ofrece con la dirección confirmada.
      ...(id === CAL_USERS.correo.id ? { email_confirmed_at: p.created_at } : {}),
    },
  };
}

/** Cookie lista para `context.addCookies()` contra `host` (p. ej. "localhost"); `id`, la persona. */
function sessionCookie(supabaseUrl, appHost, id = USER_ID) {
  const ref = new URL(supabaseUrl).hostname.split(".")[0];
  return {
    name: `sb-${ref}-auth-token`,
    value: `base64-${b64url(JSON.stringify(session(id)))}`,
    domain: appHost,
    path: "/",
    httpOnly: false,
    secure: false,
    sameSite: "Lax",
  };
}

module.exports = { ACCESS_TOKEN, TOKENS, PEOPLE, session, sessionCookie };
