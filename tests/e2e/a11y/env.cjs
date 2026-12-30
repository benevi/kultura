/**
 * Entorno de build y arranque de la red de seguridad de accesibilidad: nada
 * apunta a servicios reales (Supabase simulado en localhost, `fetch` sin red).
 * Lo comparten `playwright.a11y.config.ts`, `build.cjs` y el job de CI.
 */
const path = require("node:path");

const ROOT = path.resolve(__dirname, "../../..");
const A11Y_PORT = Number(process.env.A11Y_PORT || 3187);
const MOCK_SUPABASE_PORT = Number(process.env.MOCK_SUPABASE_PORT || 54329);
const BASE_URL = process.env.A11Y_BASE_URL || `http://localhost:${A11Y_PORT}`;
const SUPABASE_URL = `http://localhost:${MOCK_SUPABASE_PORT}`;

const A11Y_ENV = {
  NEXT_PUBLIC_SUPABASE_URL: SUPABASE_URL,
  NEXT_PUBLIC_SUPABASE_ANON_KEY: "a11y-anon-key",
  NEXT_PUBLIC_SITE_URL: BASE_URL,
  SUPABASE_SERVICE_ROLE_KEY: "a11y-service-role-key",
  TMDB_API_KEY: "a11y-tmdb",
  RAWG_API_KEY: "a11y-rawg",
  COMICVINE_KEY: "a11y-comicvine",
  ANTHROPIC_API_KEY: "sk-ant-a11y",
  MOCK_SUPABASE_PORT: String(MOCK_SUPABASE_PORT),
  NEXT_TELEMETRY_DISABLED: "1",
  // Ficha con «Sala» (fase 8.5): por defecto en `prueba`, así la ficha de hoy
  // es la que ven todos los specs y `sala-ficha.spec.ts` entra con la cookie.
  // Con `SALA_FICHA=1 npm run test:a11y` todos los specs ven «Sala».
  SALA_FICHA: process.env.SALA_FICHA || "prueba",
  // Biblioteca con «Sala» (fase 8.5 B1): igual, `sala-biblioteca.spec.ts`
  // entra con la cookie y `SALA_BIBLIOTECA=1` la enseña en todos los specs.
  SALA_BIBLIOTECA: process.env.SALA_BIBLIOTECA || "prueba",
  // Descubrir con «Sala» (fase 8.5 D1): igual, `sala-descubrir.spec.ts`
  // entra con la cookie y `SALA_DESCUBRIR=1` la enseña en todos los specs.
  SALA_DESCUBRIR: process.env.SALA_DESCUBRIR || "prueba",
  // Inicio con «Sala» (fase 8.5 I1): igual, `sala-inicio.spec.ts` entra con
  // la cookie y `SALA_INICIO=1` la enseña en todos los specs.
  SALA_INICIO: process.env.SALA_INICIO || "prueba",
  // Perfil con «Sala» (fase 8.5 P1): igual, `sala-perfil.spec.ts` entra con
  // la cookie y `SALA_PERFIL=1` la enseña en todos los specs.
  SALA_PERFIL: process.env.SALA_PERFIL || "prueba",
  // Fase 8.5 L1: las listas en «Sala», igual: con la cookie en `sala-listas.spec.ts`.
  SALA_LISTAS: process.env.SALA_LISTAS || "prueba",
  // Fase 8.5 M2: la cabecera con sesión en «Sala», igual: con la cookie en
  // `sala-marca.spec.ts`; `SALA_MARCA=1` la enseña (y la pública) en todos.
  SALA_MARCA: process.env.SALA_MARCA || "prueba",
  // Fase 8.5 A1: Ajustes en «Sala», igual: con la cookie en `sala-ajustes.spec.ts`.
  SALA_AJUSTES: process.env.SALA_AJUSTES || "prueba",
  // Fase 8.5 AM1: Amigos en «Sala», igual: con la cookie en `sala-amigos.spec.ts`.
  SALA_AMIGOS: process.env.SALA_AMIGOS || "prueba",
  // Fase 8.5 G1: Grupos en «Sala», igual: con la cookie en `sala-grupos.spec.ts`.
  SALA_GRUPOS: process.env.SALA_GRUPOS || "prueba",
  // Fase 8.5 C1: Mensajes en «Sala», igual: con la cookie en `sala-chat.spec.ts`.
  SALA_CHAT: process.env.SALA_CHAT || "prueba",
  // Fase 8.5 Cal1: el Calendario en «Sala», igual: con la cookie en `sala-calendario.spec.ts`.
  SALA_CALENDARIO: process.env.SALA_CALENDARIO || "prueba",
  // Fase 8.5 Av1: Avisos en «Sala», con la cookie de prueba.
  SALA_AVISOS: process.env.SALA_AVISOS || "prueba",
  // Fase 8.5 En1: la entrada (/login) en «Sala», con la cookie en `sala-entrada.spec.ts`.
  SALA_ENTRADA: process.env.SALA_ENTRADA || "prueba",
  // Fase 8.5 Av0c: el correo semanal, solo para `cal_correo` (la única en
  // `WEEKLY_EMAIL_ONLY`). Claves falsas: no se envía nada (`fetch` sin red y
  // los specs contestan `/api/email/preferences`).
  WEEKLY_EMAIL: "1",
  WEEKLY_EMAIL_ONLY: "cal_correo@example.com",
  RESEND_API_KEY: "a11y-resend",
  EMAIL_FROM: "KULTURA <no-reply@example.invalid>",
  EMAIL_TOKEN_SECRET: "a11y-token-secret-de-al-menos-32-caracteres",
  NODE_OPTIONS: `--require ${path.join(ROOT, "tests/e2e/a11y/offline-fetch.cjs")}`,
};

// `SALA_TODAS=1`: todas las banderas de «Sala» a 1, como cuando se active para
// todo el mundo (job «Sala encendida» del CI). La 3D no, que descarga three.js.
if (process.env.SALA_TODAS === "1") {
  for (const key of Object.keys(A11Y_ENV)) {
    if (key.startsWith("SALA_") && key !== "SALA_FICHA_3D") A11Y_ENV[key] = "1";
  }
}

module.exports = { ROOT, A11Y_PORT, MOCK_SUPABASE_PORT, BASE_URL, SUPABASE_URL, A11Y_ENV };
