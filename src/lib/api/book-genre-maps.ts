// ============================================================
// KULTURA — Géneros de libros y cómics → slug de etiqueta
//
// Google Books usa los encabezados BISAC, que encadenan la jerarquía en una
// sola cadena ("Fiction / Literary", "Juvenile Fiction / Fantasy & Magic"), y
// Open Library, materias en inglés separadas por comas ("Fiction, romance,
// general"). Aquí va cada TRAMO, en minúsculas y sin acentos; el texto lo pone
// `discoverFilters.options.genre.<slug>`. Lo que ya cubren las tablas de TMDB,
// AniList o RAWG ("fantasy", "horror"…) no se repite.
// ============================================================

/** Tramos que no dicen nada por sí solos: se quitan si hay algo más. */
export const BOOK_GENERIC_SEGMENTS: ReadonlySet<string> = new Set([
  "general",
  "other",
  "miscellaneous",
  "adult",
  "english",
]);

/** Géneros tan amplios que sobran al lado de uno concreto. */
export const BOOK_BROAD_SLUGS: ReadonlySet<string> = new Set(["ficcion", "no-ficcion"]);

/** Encabezados de ficción: solo debajo de ellos "Literary" es un género. */
export const BOOK_FICTION_SLUGS: ReadonlySet<string> = new Set(["ficcion", "infantil", "juvenil"]);

/**
 * Encabezados que Open Library encadena con comas ("Fiction, romance,
 * general"). Otros nombres llevan comas sin ser una jerarquía.
 */
export const BOOK_COMMA_HEADS: ReadonlySet<string> = new Set([
  "fiction",
  "juvenile fiction",
  "young adult fiction",
  "comics & graphic novels",
  "biography & autobiography",
]);

export const BOOK_GENRE_LABEL: Record<string, string> = {
  // ── Encabezados BISAC ─────────────────────────────────────────────────────
  fiction: "ficcion",
  "nonfiction": "no-ficcion",
  "juvenile fiction": "infantil",
  "juvenile nonfiction": "infantil",
  "young adult fiction": "juvenil",
  "young adult nonfiction": "juvenil",
  "comics & graphic novels": "comic",
  "antiques & collectibles": "coleccionismo",
  architecture: "arquitectura",
  art: "arte",
  bibles: "religion",
  "biography & autobiography": "biografia",
  "body, mind & spirit": "espiritualidad",
  "business & economics": "economia-empresa",
  computers: "informatica",
  cooking: "cocina",
  "crafts & hobbies": "manualidades",
  design: "diseno",
  education: "educacion",
  "family & relationships": "familia",
  "foreign language study": "idiomas",
  "language study": "idiomas",
  "games & activities": "juegos",
  gardening: "jardineria",
  "health & fitness": "salud",
  "house & home": "hogar",
  humor: "humor",
  "language arts & disciplines": "lengua",
  law: "derecho",
  "literary collections": "antologia",
  "literary criticism": "critica-literaria",
  mathematics: "matematicas",
  medical: "medicina",
  nature: "naturaleza",
  "performing arts": "artes-escenicas",
  pets: "animales",
  philosophy: "filosofia",
  photography: "fotografia",
  poetry: "poesia",
  "political science": "politica",
  psychology: "psicologia",
  reference: "referencia",
  religion: "religion",
  science: "ciencia",
  "self-help": "autoayuda",
  "social science": "ciencias-sociales",
  "sports & recreation": "deportes",
  "study aids": "educacion",
  "technology & engineering": "tecnologia",
  transportation: "transporte",
  travel: "viajes",
  "true crime": "cronica-negra",

  // ── Segundo nivel BISAC ───────────────────────────────────────────────────
  literary: "ficcion-literaria",
  classics: "clasicos",
  historical: "historica",
  "mystery & detective": "misterio",
  "mysteries & detective stories": "misterio",
  thrillers: "suspense",
  "war & military": "belica",
  westerns: "western",
  "humorous": "humor",
  "humorous stories": "humor",
  satire: "satira",
  "short stories": "relatos",
  "short stories (single author)": "relatos",
  anthologies: "antologia",
  "anthologies (multiple authors)": "antologia",
  "fairy tales, folk tales, legends & mythology": "cuentos-leyendas",
  "fairy tales & folklore": "cuentos-leyendas",
  "legends, myths, fables": "cuentos-leyendas",
  "fantasy & magic": "fantasia",
  "action & adventure": "accion-aventura",
  "horror & ghost stories": "terror",
  "horror & supernatural": "terror",
  occult: "sobrenatural",
  "occult & supernatural": "sobrenatural",
  ghost: "sobrenatural",
  paranormal: "sobrenatural",
  dystopian: "distopia",
  "alternative history": "ucronia",
  "alternate history": "ucronia",
  "space opera": "opera-espacial",
  "coming of age": "madurez",
  "family life": "familia",
  "contemporary women": "narrativa-femenina",
  romantic: "romance",
  "love & romance": "romance",
  "romantic comedy": "comedia-romantica",
  erotica: "erotica",
  psychological: "psicologico",
  political: "politica",
  crime: "crimen",
  epistolary: "epistolar",
  "magical realism": "realismo-magico",
  "superheroes": "superheroes",
  manga: "manga",
  "personal memoirs": "memorias",
  "essays": "ensayo",
  "sagas": "sagas",

  // ── Open Library ──────────────────────────────────────────────────────────
  "fantasy fiction": "fantasia",
  "horror fiction": "terror",
  "horror tales": "terror",
  "historical fiction": "historica",
  "adventure stories": "aventura",
  "detective and mystery stories": "misterio",
  "love stories": "romance",
  "romance fiction": "romance",
  "war stories": "belica",
  "children's fiction": "infantil",
  "children's stories": "infantil",
  "juvenile literature": "infantil",
  "young adult": "juvenil",
  "graphic novels": "comic",
  biography: "biografia",
  autobiography: "biografia",
  philosophical: "filosofia",
};
