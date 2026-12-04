/**
 * Calendario en el simulado de accesibilidad (fase 8.5 Cal1).
 *
 * Cuatro personas de prueba, una por estado, cada una con su sesión
 * (`session.cjs`): así cada spec elige el estado con la cookie, sin
 * rearrancar nada y sin tocar la biblioteca de `a11y_tester`, que ya usan
 * Biblioteca, Inicio y la ficha.
 *
 * - `eventos`: 11 títulos de los 5 formatos con fechas en las tres secciones
 *   (hoy, mañana, la semana pasada, el mes que viene, un año, sin fecha).
 * - `parcial`: los mismos, un juego cuyo proveedor está caído y 45 series
 *   pendientes sin fechas: aviso de calendario parcial y recortado.
 * - `fallo`: leer su biblioteca da 500 (`mock-supabase.cjs`): error total.
 * - `vacio`: nada en curso ni pendiente.
 *
 * `a11y_tester` sigue siendo el caso «ningún título consultado» (su manga de
 * MAL y su juego dan 503). Las fechas son relativas a hoy en Madrid: las
 * secciones salen igual cualquier día. Las respuestas de los proveedores
 * (`calendarResponse`) las sirve `offline-fetch.cjs`.
 */

const DAY = 86_400_000;
const TZ = "Europe/Madrid";

/** AAAA-MM-DD de hoy + `offset` días, en Madrid. */
function madridDay(offset = 0) {
  const p = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(
    new Date(Date.now() + offset * DAY)
  );
  const g = (t) => p.find((x) => x.type === t).value;
  return `${g("year")}-${g("month")}-${g("day")}`;
}

/** Instante (s) de las HH:MM de Madrid del día `offset`. */
function madridInstant(offset, hh, mm) {
  const day = madridDay(offset);
  // Desfase de Madrid ese día (+01:00 en invierno, +02:00 en verano).
  const probe = new Date(`${day}T12:00:00Z`);
  const local = new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", hourCycle: "h23" }).format(probe);
  const offsetH = Number(local) - 12;
  const sign = offsetH >= 0 ? "+" : "-";
  const iso = `${day}T${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}:00${sign}${String(Math.abs(offsetH)).padStart(2, "0")}:00`;
  return Math.floor(Date.parse(iso) / 1000);
}

const NOW = "2026-10-01T10:00:00.000Z";
const CAL_USERS = {
  eventos: { id: "00000000-0000-4000-8000-000000000e01", username: "cal_eventos" },
  parcial: { id: "00000000-0000-4000-8000-000000000e02", username: "cal_parcial" },
  fallo: { id: "00000000-0000-4000-8000-000000000e03", username: "cal_fallo" },
  vacio: { id: "00000000-0000-4000-8000-000000000e04", username: "cal_vacio" },
  // Fase 8.5 Av0c: la única persona a la que se ofrece el correo semanal
  // (`WEEKLY_EMAIL_ONLY` en `env.cjs`; el simulado da la dirección por confirmada),
  // con la confirmación pedida y sin pulsar. Sin nada en la biblioteca.
  correo: { id: "00000000-0000-4000-8000-000000000e05", username: "cal_correo" },
};

const MDX_ONGOING = "d1c7c817-4e59-43b7-9365-09675a149a6f";
const MDX_PENDING = "e2d8d928-5f6a-44c8-a476-1a786b25ab7a";
/** Juego cuyo proveedor (RAWG) siempre falla: el calendario de `parcial` es parcial. */
const GAME_DOWN = "game_9399999";

// [media_id, status, title]
const EVENT_ROWS = [
  ["tv_9100001", "in_progress", "La casa del dragón"],
  ["tv_9100002", "in_progress", "Stranger Things"],
  ["anime_al-9400001", "in_progress", "葬送のフリーレン"],
  [`manga_${MDX_ONGOING}`, "in_progress", "One Piece"],
  ["tv_9100003", "pending", "Severance"],
  ["anime_al-9400002", "pending", "Chainsaw Man: Reze"],
  ["movie_9200001", "pending", "Dune: Parte Tres"],
  ["movie_9200002", "pending", "Una película sin fechas en España"],
  ["game_9300001", "pending", "Hollow Knight: Silksong"],
  ["game_9300002", "pending", "GTA VI"],
  [`manga_${MDX_PENDING}`, "pending", "Chainsaw Man"],
];
const PARTIAL_ROWS = [
  ...EVENT_ROWS.slice(0, 4),
  // El primero de los pendientes: entra seguro en lo que se consulta.
  [GAME_DOWN, "pending", "Un juego sin proveedor"],
  ...EVENT_ROWS.slice(4),
  ...Array.from({ length: 45 }, (_, i) => [`tv_${9150000 + i}`, "pending", `Serie pendiente ${i + 1}`]),
];

const user = (u) => ({
  id: u.id,
  email: `${u.username}@example.com`,
  username: u.username,
  avatar_color: "blue",
  avatar_initials: "CA",
  avatar_icon: null,
  bio: null,
  preferred_locale: "es",
  library_visibility: "friends",
  onboarded_at: NOW,
  created_at: NOW,
  updated_at: NOW,
});

/** Filas de `users`, `user_media` y `media` de las personas del calendario. */
function calendarTables() {
  const users = Object.values(CAL_USERS).map(user);
  const userMedia = [];
  const media = new Map();
  const add = (owner, rows, tag) =>
    rows.forEach(([media_id, status, title], i) => {
      userMedia.push({
        id: `00000000-0000-4000-8${tag}-${String(i).padStart(12, "0")}`,
        user_id: owner.id,
        media_id,
        status,
        rating10: null,
        watched_at: null,
        created_at: NOW,
        // Más reciente primero: el orden de la consulta (y del recorte) es el de la lista.
        updated_at: new Date(Date.parse(NOW) - i * 60_000).toISOString(),
      });
      const cut = media_id.indexOf("_");
      media.set(media_id, {
        id: media_id,
        external_id: media_id.slice(cut + 1),
        type: media_id.slice(0, cut),
        title,
        poster: null,
        backdrop: null,
        year: 2026,
        synopsis: null,
        genres: [],
        metadata: null,
        updated_at: NOW,
      });
    });
  add(CAL_USERS.eventos, EVENT_ROWS, "e01");
  add(CAL_USERS.parcial, PARTIAL_ROWS, "e02");
  return { users, user_media: userMedia, media: [...media.values()] };
}

/**
 * Respuesta de un proveedor del calendario para estos títulos (`{ status, body }`),
 * o `undefined` si la petición no es de ellos (sigue el simulado de siempre).
 */
function calendarResponse(url, init) {
  const host = url.hostname;
  const path = url.pathname;
  const ok = (body) => ({ status: 200, body });
  const down = () => ({ status: 503, body: { error: "offline (a11y CI)" } });

  if (host === "api.themoviedb.org") {
    const tv = path.match(/^\/3\/tv\/(\d+)$/);
    if (tv) {
      const id = Number(tv[1]);
      const ep = (off, s, e, name) => ({ air_date: madridDay(off), season_number: s, episode_number: e, name });
      const map = {
        // Cal2: el original sale de la misma respuesta (traducido → original debajo; igual → `lang` en el título).
        9100001: {
          original_name: "House of the Dragon",
          original_language: "en",
          next_episode_to_air: ep(0, 3, 4, "El príncipe pícaro"),
          last_episode_to_air: ep(-3, 3, 3, "Sangre y fuego"),
        },
        9100002: { original_name: "Stranger Things", original_language: "en", next_episode_to_air: ep(1, 5, 7, "El abismo"), last_episode_to_air: ep(-6, 5, 6, null) },
        9100003: { next_episode_to_air: ep(9, 3, 1, null), last_episode_to_air: null, first_air_date: "2022-02-18" },
      };
      if (map[id]) return ok({ id, first_air_date: null, ...map[id] });
      if (id >= 9150000 && id < 9150100) return ok({ id, first_air_date: "2020-01-01", next_episode_to_air: null, last_episode_to_air: null });
      return undefined;
    }
    const mv = path.match(/^\/3\/movie\/(\d+)$/);
    if (mv) {
      const id = Number(mv[1]);
      const rd = (country, list) => ({
        iso_3166_1: country,
        release_dates: list.map(([off, type]) => ({ release_date: `${madridDay(off)}T00:00:00.000Z`, type })),
      });
      const map = {
        9200001: { release_date: madridDay(16), release_dates: { results: [rd("ES", [[16, 3], [60, 4]]), rd("US", [[15, 3]])] } },
        9200002: { release_date: madridDay(5), release_dates: { results: [] } },
      };
      if (map[id]) return ok({ id, ...map[id] });
      return undefined;
    }
    return undefined;
  }
  if (host === "api.rawg.io") {
    const id = Number(path.split("/").pop());
    const map = {
      9300001: { released: madridDay(6), tba: false },
      9300002: { released: `${Number(madridDay(0).slice(0, 4)) + 1}-12-31`, tba: true },
    };
    return map[id] ? ok({ id, ...map[id] }) : undefined;
  }
  if (host === "graphql.anilist.co") {
    // Solo la consulta del calendario con estos ids: el resto de AniList (el
    // manga de `a11y_tester` por su id de MAL…) sigue cayendo como siempre.
    let variables = {};
    try {
      variables = JSON.parse(typeof init?.body === "string" ? init.body : "{}").variables ?? {};
    } catch {
      variables = {};
    }
    const ids = Array.isArray(variables.ids) ? variables.ids : [];
    if (!ids.some((id) => id === 9400001 || id === 9400002) || variables.malAnime || variables.malManga) return undefined;
    const next = Number(madridDay(0).slice(0, 4)) + 1;
    return ok({
      data: {
        byId: {
          media: [
            {
              id: 9400001,
              idMal: null,
              type: "ANIME",
              title: { romaji: "Sousou no Frieren", native: "葬送のフリーレン" },
              status: "RELEASING",
              startDate: { year: 2026, month: 10, day: 1 },
              nextAiringEpisode: { airingAt: madridInstant(0, 23, 30), episode: 12 },
            },
            { id: 9400002, idMal: null, type: "ANIME", status: "NOT_YET_RELEASED", startDate: { year: next, month: 1, day: null }, nextAiringEpisode: null },
          ],
        },
      },
    });
  }
  if (host === "api.mangadex.org") {
    const id = path.split("/")[2];
    const at = (off, hh) => new Date(madridInstant(off, hh, 0) * 1000).toISOString();
    const ch = (chapter, lang, iso) => ({ attributes: { chapter, translatedLanguage: lang, publishAt: iso, readableAt: iso } });
    if (id === MDX_ONGOING) return ok({ data: [ch("1135", "es", at(-2, 17)), ch("1136", "es", at(5, 17))] });
    return down();
  }
  return undefined;
}

/** La biblioteca de `fallo` responde 500 (`mock-supabase.cjs`). */
function calendarLibraryFails(table, url) {
  return table === "user_media" && url.searchParams.get("user_id") === `eq.${CAL_USERS.fallo.id}`;
}

module.exports = { CAL_USERS, calendarTables, calendarResponse, calendarLibraryFails };
