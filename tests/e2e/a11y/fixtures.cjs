/**
 * Datos fijos de la red de seguridad de accesibilidad (ACC-18).
 *
 * El job de CI no llama a ningún proveedor ni a Supabase de verdad:
 * - `offline-fetch.cjs` responde en el propio proceso de Next a TMDB (y
 *   devuelve 503 al resto de proveedores, que la app ya trata como caídos);
 * - `mock-supabase.mjs` hace de Supabase (auth + PostgREST) en localhost.
 * Así cada ejecución pinta exactamente lo mismo y no hay flakes de red.
 */

const { calendarTables } = require("./calendar-fixtures.cjs");

const USER_ID = "00000000-0000-4000-8000-000000000001";
const FRIEND_ID = "00000000-0000-4000-8000-000000000002";
const LIST_ID = "00000000-0000-4000-8000-0000000000a1";
/** Lista pública de benevi (fase 8.5 P3): `/u/benevi/l/…` en `pages.spec.ts`. */
const PUBLIC_LIST_ID = "00000000-0000-4000-8000-0000000000a2";
/** Lista colaborativa del amigo de la que el usuario es miembro (fase 8.5 L1: `/lists`). */
const MEMBER_LIST_ID = "00000000-0000-4000-8000-0000000000a3";
const GROUP_ID = "00000000-0000-4000-8000-0000000000b1";
const CONVERSATION_ID = "00000000-0000-4000-8000-0000000000c1";
/** Fase 8.5 C1: las otras tres conversaciones de /chat (ver `tables`). */
const CONVERSATION_MINE_ID = "00000000-0000-4000-8000-0000000000c2";
const CONVERSATION_LEFT_ID = "00000000-0000-4000-8000-0000000000c3";
const CONVERSATION_EMPTY_ID = "00000000-0000-4000-8000-0000000000c4";
/**
 * Fase 8.5 G0a: un grupo privado al que `lucia_lee` invitó al usuario. No
 * está en `groups` (la RLS no deja leer un privado antes de entrar) y el aviso
 * ya está leído (abrir Avisos lo marca): la invitación sigue pendiente.
 */
const PRIVATE_GROUP_ID = "00000000-0000-4000-8000-0000000000b2";
const GROUP_INVITATION_ID = "00000000-0000-4000-8000-0000000000b3";
/**
 * Fase 8.5 G0c: grupos públicos de `lucia_lee`. En «Club de lectura» el
 * usuario es miembro (puede salir); en «Club de series», no (puede unirse).
 * «Club secreto» es privado y el usuario es miembro: al salir vuelve a /groups.
 */
const MEMBER_GROUP_ID = "00000000-0000-4000-8000-0000000000b5";
const OPEN_GROUP_ID = "00000000-0000-4000-8000-0000000000b6";
const SECRET_GROUP_ID = "00000000-0000-4000-8000-0000000000b7";
const NOW = "2026-10-01T10:00:00.000Z";
/** `NOW` menos `h` horas, en ISO (fase 8.5 C1, fechas de las conversaciones). */
const AGO = (h) => new Date(Date.parse(NOW) - h * 3600_000).toISOString();

const user = {
  id: USER_ID,
  email: "a11y@example.com",
  username: "a11y_tester",
  avatar_color: "blue",
  avatar_initials: "AT",
  avatar_icon: null,
  bio: null,
  preferred_locale: "es",
  library_visibility: "friends",
  onboarded_at: NOW,
  created_at: NOW,
  updated_at: NOW,
};

const friend = {
  ...user,
  id: FRIEND_ID,
  email: "friend@example.com",
  username: "lucia_lee",
  avatar_color: "purple",
  avatar_initials: "LL",
};

/** Usuario público de `/u/benevi` (perfil y colección públicos). */
const benevi = {
  ...user,
  id: "00000000-0000-4000-8000-000000000003",
  email: "benevi@example.com",
  username: "benevi",
  avatar_color: "orange",
  avatar_initials: "BE",
  library_visibility: "public",
};

/**
 * Fase 8.5 P2: los otros dos estados de amistad del perfil. A `nora_pide` le
 * ha pedido amistad el usuario de prueba; `pau_pide` se la ha pedido a él.
 */
const nora = {
  ...user,
  id: "00000000-0000-4000-8000-000000000004",
  email: "nora@example.com",
  username: "nora_pide",
  avatar_color: "green",
  avatar_initials: "NO",
};
const pau = {
  ...user,
  id: "00000000-0000-4000-8000-000000000005",
  email: "pau@example.com",
  username: "pau_pide",
  avatar_color: "teal",
  avatar_initials: "PA",
};

/**
 * Fase 8.5 AM0a: amistades y bloqueos de `/friends`. `marta_amiga` es la
 * segunda amiga (la pidió ella: la amistad en el otro sentido que la de
 * `lucia_lee`). `bruno_bloqueado` está bloqueado por el usuario de prueba y
 * `olga_bloquea` le ha bloqueado a él: ninguno de los dos sale al buscar.
 */
const marta = {
  ...user,
  id: "00000000-0000-4000-8000-000000000006",
  email: "marta@example.com",
  username: "marta_amiga",
  avatar_color: "red",
  avatar_initials: "MA",
};
const bruno = {
  ...user,
  id: "00000000-0000-4000-8000-000000000007",
  email: "bruno@example.com",
  username: "bruno_bloqueado",
  avatar_color: "orange",
  avatar_initials: "BR",
};
const olga = {
  ...user,
  id: "00000000-0000-4000-8000-000000000008",
  email: "olga@example.com",
  username: "olga_bloquea",
  avatar_color: "teal",
  avatar_initials: "OL",
};

/**
 * Fase 8.5 G5: 25 miembros más de «Club secreto» (27 en total), para que
 * «Miembros» enseñe los 20 primeros y «Ver todos» traiga el resto.
 */
const SOCIOS = Array.from({ length: 25 }, (_, i) => {
  const n = String(i + 1).padStart(2, "0");
  return {
    ...user,
    id: `00000000-0000-4000-8000-0000000005${n}`,
    email: `socio${n}@example.com`,
    username: `socio_${n}`,
    avatar_color: "blue",
    avatar_initials: `S${n[1]}`,
  };
});

const MOVIES = [
  { id: 550, title: "El club de la lucha", year: 1999 },
  { id: 603, title: "Matrix", year: 1999 },
  { id: 27205, title: "Origen", year: 2010 },
  { id: 157336, title: "Interstellar", year: 2014 },
  { id: 680, title: "Pulp Fiction", year: 1994 },
  { id: 13, title: "Forrest Gump", year: 1994 },
  { id: 238, title: "El padrino", year: 1972 },
  { id: 424, title: "La lista de Schindler", year: 1993 },
];

function tmdbMovie(m, i) {
  return {
    id: m.id,
    title: m.title,
    original_title: m.title,
    name: m.title,
    original_name: m.title,
    overview: `Sinopsis de prueba de ${m.title}.`,
    // Sin portada real: la app pinta su gradiente y las peticiones de imagen
    // las corta el test igualmente.
    poster_path: `/a11y-${m.id}.jpg`,
    backdrop_path: `/a11y-${m.id}-b.jpg`,
    release_date: `${m.year}-06-15`,
    first_air_date: `${m.year}-06-15`,
    vote_average: 8.4 - i * 0.1,
    vote_count: 20000 - i * 100,
    popularity: 100 - i,
    genre_ids: [18, 53],
    original_language: "en",
    adult: false,
    media_type: "movie",
  };
}

const tmdbResults = MOVIES.map(tmdbMovie);

/**
 * «Dónde ver» (TMDB, datos de JustWatch) para dos obras: 550 con la página de
 * TMDB (cada plataforma es un enlace) y 603 sin ella (la fila no tiene
 * enlaces y se mueve con las flechas). Nombres largos y varias modalidades
 * para que la fila desborde a 390 px y algún nombre se parta.
 */
const PROVIDERS = {
  550: {
    ES: {
      link: "https://www.themoviedb.org/movie/550-fight-club/watch?locale=ES",
      flatrate: [
        { provider_name: "Amazon Prime Video", logo_path: "/a.jpg" },
        { provider_name: "Movistar Plus+ Ficción Total", logo_path: "/b.jpg" },
        { provider_name: "Netflix", logo_path: "/c.jpg" },
      ],
      rent: [
        { provider_name: "Apple TV", logo_path: "/d.jpg" },
        { provider_name: "Google Play Movies", logo_path: "/e.jpg" },
        { provider_name: "Rakuten TV", logo_path: "/f.jpg" },
      ],
      buy: [
        { provider_name: "Apple TV", logo_path: "/d.jpg" },
        { provider_name: "Google Play Movies", logo_path: "/e.jpg" },
      ],
    },
  },
  603: {
    ES: {
      flatrate: [
        { provider_name: "Filmin", logo_path: "/g.jpg" },
        { provider_name: "HBO Max", logo_path: "/h.jpg" },
      ],
      rent: [
        { provider_name: "Apple TV", logo_path: "/d.jpg" },
        { provider_name: "Google Play Movies", logo_path: "/e.jpg" },
        { provider_name: "Rakuten TV", logo_path: "/f.jpg" },
        { provider_name: "Amazon Video", logo_path: "/i.jpg" },
      ],
    },
  },
};

/**
 * Tráiler (F3): solo 550 lo tiene; 603 se queda sin él. La clave es inventada:
 * en las pruebas nada sale a YouTube (`isolateNetwork` corta la red de fuera).
 */
const VIDEOS = {
  550: [{ site: "YouTube", type: "Trailer", key: "Kultura0550", name: "Tráiler" }],
};

function videos(id) {
  return { id, results: VIDEOS[id] ?? [] };
}

/**
 * Imágenes (F5b): una apaisada con rótulo (`es`) y otra sin él (`null`); la
 * sala elige la segunda. Las rutas son inventadas, como las de la ficha.
 */
function images(id) {
  return {
    id,
    backdrops: [
      { file_path: `/a11y-${id}-rotulo.jpg`, iso_639_1: "es", vote_average: 6, width: 1920 },
      { file_path: `/a11y-${id}-sin-rotulo.jpg`, iso_639_1: null, vote_average: 5, width: 1920 },
    ],
  };
}

function watchProviders(id) {
  return { id, results: PROVIDERS[id] ?? {} };
}

/**
 * Solo con ficha (no sale en listas ni búsquedas): un título japonés, sin
 * espacios, para el nombre accesible del rótulo (`sala-ficha.spec.ts`).
 */
const DETAIL_ONLY = { 129: { id: 129, title: "千と千尋の神隠し", year: 2001 } };

function tmdbDetail(id) {
  const base = tmdbResults.find((m) => m.id === id) ?? tmdbMovie(DETAIL_ONLY[id] ?? { id, title: `Título ${id}`, year: 2020 }, 0);
  return {
    ...base,
    runtime: 139,
    number_of_seasons: 1,
    number_of_episodes: 8,
    status: "Released",
    tagline: "",
    genres: [
      { id: 18, name: "Drama" },
      { id: 53, name: "Suspense" },
    ],
    credits: { cast: [], crew: [] },
    videos: videos(id),
    "watch/providers": watchProviders(id),
    external_ids: {},
    production_companies: [],
    spoken_languages: [],
  };
}

/** Respuesta de TMDB para una ruta `/3/...` (null = 404). */
function tmdbResponse(pathname) {
  const detail = pathname.match(/^\/3\/(movie|tv)\/(\d+)(\/.*)?$/);
  if (detail) {
    const [, , id, sub] = detail;
    if (!sub) return tmdbDetail(Number(id));
    if (sub === "/videos") return videos(Number(id));
    if (sub === "/watch/providers") return watchProviders(Number(id));
    if (sub === "/images") return images(Number(id));
    if (sub === "/credits") return { id: Number(id), cast: [], crew: [] };
    if (sub === "/external_ids") return { id: Number(id) };
    // recommendations, similar…
    return { page: 1, total_pages: 1, total_results: tmdbResults.length, results: tmdbResults };
  }
  if (pathname.startsWith("/3/genre/")) {
    return {
      genres: [
        { id: 18, name: "Drama" },
        { id: 53, name: "Suspense" },
        { id: 35, name: "Comedia" },
      ],
    };
  }
  if (pathname === "/3/configuration") return { images: {} };
  return { page: 1, total_pages: 1, total_results: tmdbResults.length, results: tmdbResults };
}

/**
 * Dos obras de otros formatos para la biblioteca (fase 8.5 B1): un manga con
 * el título en japonés y un videojuego. El videojuego, sin portada: se ve el respaldo.
 */
const OTHER_MEDIA = [
  // Con portada (fase 8.5 I2b): es el hero de Inicio, que se tiñe con su color.
  // Sin red, el navegador recibe un píxel; `sala-inicio.spec.ts` sirve una imagen de color.
  {
    id: "manga_108556",
    external_id: "108556",
    type: "manga",
    title: "転生したらスライムだった件",
    year: 2014,
    poster: "https://image.tmdb.org/t/p/w500/a11y-slime.jpg",
  },
  { id: "game_326243", external_id: "326243", type: "game", title: "Elden Ring", year: 2022 },
];

/** Filas de `media` (catálogo cacheado) para listas y biblioteca. */
const mediaRows = MOVIES.slice(0, 4).map((m) => ({
  id: `movie_${m.id}`,
  external_id: String(m.id),
  type: "movie",
  title: m.title,
  poster: null,
  backdrop: null,
  year: m.year,
  synopsis: `Sinopsis de prueba de ${m.title}.`,
  genres: ["Drama"],
  metadata: null,
  updated_at: NOW,
}));
for (const m of OTHER_MEDIA) {
  mediaRows.push({ ...m, poster: m.poster ?? null, backdrop: null, synopsis: `Sinopsis de prueba de ${m.title}.`, genres: [], metadata: null, updated_at: NOW });
}

const list = {
  id: LIST_ID,
  owner_id: USER_ID,
  name: "Pelis para el finde",
  media_type: "movie",
  is_collaborative: true,
  is_public: false,
  created_at: NOW,
};

const group = {
  id: GROUP_ID,
  name: "Club de cine",
  description: "Hablamos de pelis",
  owner_id: USER_ID,
  cover_color: "oklch(68% 0.24 350)",
  is_public: true,
  icon: null,
  created_at: NOW,
};

/** Tablas de PostgREST. Lo que no está aquí responde vacío. */
/**
 * Fase 8.5 G4: 55 publicaciones de `lucia_lee` en «Club secreto», de más nueva
 * a más antigua (el simulado no ordena: las da en este orden). Al abrir el
 * grupo llegan 50 y «Ver anteriores» trae las 5 restantes (`lt` en el
 * simulado).
 */
const SECRET_POSTS = Array.from({ length: 55 }, (_, i) => ({
  id: `00000000-0000-4000-8000-${(0xd100 + i).toString(16).padStart(12, "0")}`,
  group_id: SECRET_GROUP_ID,
  user_id: FRIEND_ID,
  content: `Secreto número ${i + 1}`,
  created_at: new Date(Date.parse("2026-09-30T10:00:00.000Z") - i * 3_600_000).toISOString(),
}));

const tables = {
  users: [user, friend, benevi, nora, pau, marta, bruno, olga, ...SOCIOS],
  media: mediaRows,
  lists: [
    list,
    {
      id: PUBLIC_LIST_ID,
      owner_id: benevi.id,
      name: "Imprescindibles",
      media_type: "movie",
      is_collaborative: false,
      is_public: true,
      created_at: NOW,
    },
    {
      id: MEMBER_LIST_ID,
      owner_id: FRIEND_ID,
      name: "Ranking de terror",
      media_type: "mixed",
      is_collaborative: true,
      is_public: false,
      created_at: NOW,
      template: "ranking",
    },
  ],
  // `benevi` es miembro de la colaborativa de quien mira (fase 8.5 L4: quitar miembro en «Sala»).
  list_members: [
    { list_id: MEMBER_LIST_ID, user_id: USER_ID },
    { list_id: LIST_ID, user_id: benevi.id },
  ],
  list_items: [
    ...mediaRows.slice(0, 2).map((m, i) => ({
      id: `00000000-0000-4000-8000-0000000000d${i}`,
      list_id: LIST_ID,
      media_id: m.id,
      added_by: USER_ID,
      added_at: NOW,
    })),
    {
      id: "00000000-0000-4000-8000-0000000000d9",
      list_id: PUBLIC_LIST_ID,
      media_id: "movie_550",
      added_by: benevi.id,
      added_at: NOW,
    },
  ],
  // Matrix ya está en la biblioteca: su ficha enseña "Actualizar" y "Quitar".
  user_media: [
    {
      id: "00000000-0000-4000-8000-0000000000a9",
      user_id: USER_ID,
      media_id: "movie_603",
      status: "completed",
      rating10: 8,
      watched_at: null,
      created_at: NOW,
      updated_at: NOW,
    },
    // Biblioteca (fase 8.5 B1): tres formatos y un título en japonés.
    {
      id: "00000000-0000-4000-8000-0000000000aa",
      user_id: USER_ID,
      media_id: "manga_108556",
      status: "in_progress",
      rating10: null,
      // Fase 8.5 B2: la tarjeta de «Sala» dice por dónde va («Cap. 34 · Vol. 5»).
      progress_chapter: 34,
      progress_volume: 5,
      watched_at: null,
      created_at: NOW,
      updated_at: NOW,
    },
    {
      id: "00000000-0000-4000-8000-0000000000ab",
      user_id: USER_ID,
      media_id: "game_326243",
      status: "pending",
      rating10: 7,
      watched_at: null,
      created_at: NOW,
      updated_at: NOW,
    },
    // Actividad de la amiga (fase 8.5 I2b-2): Inicio la enseña en «Actividad reciente».
    {
      id: "00000000-0000-4000-8000-0000000000ac",
      user_id: FRIEND_ID,
      media_id: "movie_603",
      status: "completed",
      rating10: 8,
      watched_at: null,
      created_at: NOW,
      updated_at: NOW,
    },
  ],
  // Un bloqueo en cada sentido (AM0a): `has_block_with` los ve los dos;
  // la lista de bloqueados de quien mira, solo el suyo (como la RLS).
  blocks: [
    { blocker_id: USER_ID, blocked_id: bruno.id, created_at: NOW },
    { blocker_id: olga.id, blocked_id: USER_ID, created_at: NOW },
  ],
  groups: [
    group,
    { ...group, id: MEMBER_GROUP_ID, name: "Club de lectura", description: "Leemos juntos", owner_id: FRIEND_ID },
    { ...group, id: OPEN_GROUP_ID, name: "Club de series", description: "Una serie al mes", owner_id: FRIEND_ID },
    { ...group, id: SECRET_GROUP_ID, name: "Club secreto", description: null, owner_id: FRIEND_ID, is_public: false },
  ],
  // Fase 8.5 G6: en «Club de cine» (del usuario) están vetadas `nora` y `pau`
  // (expulsadas): las ve en «Vetados» y puede dejarlas volver.
  group_bans: [
    { group_id: GROUP_ID, user_id: pau.id, banned_by: USER_ID, created_at: "2026-09-20T10:00:00.000Z" },
    { group_id: GROUP_ID, user_id: nora.id, banned_by: USER_ID, created_at: "2026-09-10T10:00:00.000Z" },
  ],
  group_invitations: [
    {
      id: GROUP_INVITATION_ID,
      group_id: PRIVATE_GROUP_ID,
      inviter_id: FRIEND_ID,
      invitee_id: USER_ID,
      status: "pending",
      created_at: NOW,
    },
  ],
  notifications: [
    {
      id: "00000000-0000-4000-8000-0000000000b4",
      user_id: USER_ID,
      type: "group_invite",
      payload: {
        groupId: PRIVATE_GROUP_ID,
        groupName: "Club privado",
        invitationId: GROUP_INVITATION_ID,
        fromUserId: FRIEND_ID,
        fromUsername: "lucia_lee",
      },
      read_at: NOW,
      created_at: NOW,
    },
    // G0d: invitación de `olga_bloquea`, que luego bloqueó al usuario
    // (bloquear borra la invitación, no el aviso): no debe salir.
    {
      id: "00000000-0000-4000-8000-0000000000b9",
      user_id: USER_ID,
      type: "group_invite",
      payload: {
        groupId: "00000000-0000-4000-8000-0000000000ba",
        groupName: "Club de olga",
        invitationId: "00000000-0000-4000-8000-0000000000bb",
        fromUserId: olga.id,
        fromUsername: "olga_bloquea",
      },
      read_at: NOW,
      created_at: NOW,
    },
  ],
  group_members: [
    { group_id: GROUP_ID, user_id: USER_ID, role: "owner", joined_at: NOW },
    { group_id: MEMBER_GROUP_ID, user_id: FRIEND_ID, role: "owner", joined_at: NOW },
    { group_id: MEMBER_GROUP_ID, user_id: USER_ID, role: "member", joined_at: NOW },
    { group_id: OPEN_GROUP_ID, user_id: FRIEND_ID, role: "owner", joined_at: NOW },
    { group_id: SECRET_GROUP_ID, user_id: FRIEND_ID, role: "owner", joined_at: NOW },
    { group_id: SECRET_GROUP_ID, user_id: USER_ID, role: "member", joined_at: NOW },
    // G0d: `bruno_bloqueado` (el usuario le bloqueó) y `olga_bloquea` (ella
    // bloqueó al usuario) están en «Club de lectura» (el usuario es miembro:
    // no los ve) y en «Club de cine» (el usuario es el dueño: los ve en
    // «Miembros», pero no sus publicaciones).
    { group_id: MEMBER_GROUP_ID, user_id: bruno.id, role: "member", joined_at: NOW },
    { group_id: MEMBER_GROUP_ID, user_id: olga.id, role: "member", joined_at: NOW },
    { group_id: GROUP_ID, user_id: bruno.id, role: "member", joined_at: NOW },
    { group_id: GROUP_ID, user_id: olga.id, role: "member", joined_at: NOW },
    ...SOCIOS.map((s) => ({ group_id: SECRET_GROUP_ID, user_id: s.id, role: "member", joined_at: NOW })),
  ],
  group_posts: [
    { id: "00000000-0000-4000-8000-0000000000d1", group_id: MEMBER_GROUP_ID, user_id: FRIEND_ID, content: "Este mes, Rayuela.", created_at: NOW },
    { id: "00000000-0000-4000-8000-0000000000d2", group_id: MEMBER_GROUP_ID, user_id: bruno.id, content: "Publicación de bruno en lectura", created_at: NOW },
    { id: "00000000-0000-4000-8000-0000000000d3", group_id: MEMBER_GROUP_ID, user_id: olga.id, content: "Publicación de olga en lectura", created_at: NOW },
    { id: "00000000-0000-4000-8000-0000000000d4", group_id: GROUP_ID, user_id: bruno.id, content: "Publicación de bruno en cine", created_at: NOW },
    { id: "00000000-0000-4000-8000-0000000000d5", group_id: GROUP_ID, user_id: olga.id, content: "Publicación de olga en cine", created_at: NOW },
    ...SECRET_POSTS,
  ],
  friendships: [
    {
      id: "00000000-0000-4000-8000-0000000000e1",
      requester_id: USER_ID,
      receiver_id: FRIEND_ID,
      status: "accepted",
      created_at: NOW,
    },
    {
      id: "00000000-0000-4000-8000-0000000000e2",
      requester_id: USER_ID,
      receiver_id: nora.id,
      status: "pending",
      created_at: NOW,
    },
    {
      id: "00000000-0000-4000-8000-0000000000e3",
      requester_id: pau.id,
      receiver_id: USER_ID,
      status: "pending",
      created_at: NOW,
    },
    {
      id: "00000000-0000-4000-8000-0000000000e4",
      requester_id: marta.id,
      receiver_id: USER_ID,
      status: "accepted",
      created_at: NOW,
    },
  ],
  // Fase 8.5 C1: cuatro conversaciones para la lista de /chat, de más reciente
  // a más antigua: con `lucia_lee`, sin leer (su mensaje es posterior a la
  // última lectura); con `benevi`, la última tuya; con `marta_amiga`, que salió
  // (sin su fila de miembro); con `bruno_bloqueado`, vacía.
  conversations: [
    { id: CONVERSATION_ID, created_at: NOW, last_message_at: NOW },
    { id: CONVERSATION_MINE_ID, created_at: AGO(26), last_message_at: AGO(26) },
    { id: CONVERSATION_LEFT_ID, created_at: AGO(80), last_message_at: AGO(74) },
    { id: CONVERSATION_EMPTY_ID, created_at: AGO(120), last_message_at: AGO(120) },
  ],
  conversation_members: [
    { conversation_id: CONVERSATION_ID, user_id: USER_ID, last_read_at: AGO(1) },
    { conversation_id: CONVERSATION_ID, user_id: FRIEND_ID, last_read_at: NOW },
    { conversation_id: CONVERSATION_MINE_ID, user_id: USER_ID, last_read_at: AGO(26) },
    { conversation_id: CONVERSATION_MINE_ID, user_id: benevi.id, last_read_at: AGO(30) },
    { conversation_id: CONVERSATION_LEFT_ID, user_id: USER_ID, last_read_at: AGO(74) },
    { conversation_id: CONVERSATION_EMPTY_ID, user_id: USER_ID, last_read_at: AGO(120) },
    { conversation_id: CONVERSATION_EMPTY_ID, user_id: bruno.id, last_read_at: AGO(120) },
  ],
  messages: [
    {
      id: "00000000-0000-4000-8000-0000000000f1",
      conversation_id: CONVERSATION_ID,
      sender_id: FRIEND_ID,
      content: "¿Has visto Origen?",
      created_at: NOW,
    },
    {
      id: "00000000-0000-4000-8000-000000000c21",
      conversation_id: CONVERSATION_MINE_ID,
      sender_id: benevi.id,
      content: "¿Me pasas tu lista de pelis de ciencia ficción?",
      created_at: AGO(28),
    },
    {
      id: "00000000-0000-4000-8000-000000000c22",
      conversation_id: CONVERSATION_MINE_ID,
      sender_id: USER_ID,
      content: "Te la paso esta noche, que la estoy terminando de ordenar por décadas",
      created_at: AGO(26),
    },
    {
      id: "00000000-0000-4000-8000-000000000c31",
      conversation_id: CONVERSATION_LEFT_ID,
      sender_id: marta.id,
      content: "¡Gracias por la recomendación!",
      created_at: AGO(74),
    },
  ],
};

// Fase 8.5 Cal1: las personas del calendario, con su biblioteca (`calendar-fixtures.cjs`).
{
  const cal = calendarTables();
  tables.users.push(...cal.users);
  tables.user_media.push(...cal.user_media);
  tables.media.push(...cal.media);
}

// Fase 8.5 Av0c: `cal_correo` pidió el correo semanal hace una hora y aún no
// ha pulsado el enlace (caduca a los 7 días: la hora es la de verdad).
{
  const { CAL_USERS } = require("./calendar-fixtures.cjs");
  const requested = new Date(Date.now() - 60 * 60 * 1000).toISOString();
  tables.email_preferences = [
    {
      user_id: CAL_USERS.correo.id,
      weekly_digest: false,
      consent_version: null,
      consented_at: null,
      unsubscribed_at: null,
      optin_requested_at: requested,
      confirmed_email_hash: null,
      updated_at: requested,
    },
  ];
}

// Fase 8.5 En0a: sin la aceptación de edad y términos en `account_state`, el
// layout de la app manda a /welcome. Todas las personas del simulado la tienen
// (y el onboarding hecho); un spec que quiera la casilla quita la fila.
tables.account_state = tables.users.map((u) => ({
  user_id: u.id,
  terms_accepted_at: NOW,
  terms_version: "2026-10",
  onboarded_at: NOW,
  deletion_requested_at: null,
}));

module.exports = {
  USER_ID,
  FRIEND_ID,
  LIST_ID,
  PUBLIC_LIST_ID,
  MEMBER_LIST_ID,
  GROUP_ID,
  PRIVATE_GROUP_ID,
  GROUP_INVITATION_ID,
  MEMBER_GROUP_ID,
  OPEN_GROUP_ID,
  SECRET_GROUP_ID,
  CONVERSATION_ID,
  CONVERSATION_MINE_ID,
  CONVERSATION_LEFT_ID,
  CONVERSATION_EMPTY_ID,
  NOW,
  user,
  tables,
  tmdbResponse,
};
