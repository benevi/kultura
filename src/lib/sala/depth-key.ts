// ============================================================
// KULTURA — Clave de los mapas de profundidad de la sala (fase 8.5, 3D-3a)
//
// La máscara y la profundidad de `media_depth` solo valen para LA IMAGEN EXACTA
// de la que salieron, así que la clave es la imagen y no la obra: el proveedor
// y la ruta del archivo, sin tamaño ni consulta.
//
//   https://image.tmdb.org/t/p/w1280/kqjL17yufvn9OVLyXYpvtyrFfak.jpg
//     → tmdb/kqjL17yufvn9OVLyXYpvtyrFfak.jpg
//   https://media.rawg.io/media/resize/1280/-/games/b45/b45575….jpg
//     → rawg/games/b45/b45575….jpg
//
// Si la ficha cambia de imagen, la clave cambia y la sala sale en 2D: nunca
// pinta unos mapas desalineados. Otros proveedores: `null` (sin 3D).
//
// Es LA ÚNICA función que la calcula: la tarea de Actions (3D-2) recibe la clave
// ya hecha y compone con ella la URL que baja (`scripts/sala-depth/build.py`);
// su prueba lee los mismos casos (`tests/unit/sala/depth-key-cases.json`).
// ============================================================

/** Proveedores con mapas (decisión del 09-12-2026: TMDB y RAWG). */
export type SalaDepthProvider = "tmdb" | "rawg";

/** Un trozo de ruta que se acepta tal cual: sin `..`, sin vacíos, sin caracteres raros. */
const SEGMENT = /^[A-Za-z0-9._-]+$/;
const FILE = /\.(jpe?g|png|webp)$/i;

function cleanPath(parts: string[]): string | null {
  if (parts.length === 0) return null;
  for (const p of parts) if (!SEGMENT.test(p) || p === "." || p === "..") return null;
  return FILE.test(parts[parts.length - 1]) ? parts.join("/") : null;
}

/** El proveedor de una clave (`tmdb/…` → `tmdb`), o `null` si no es una clave válida. */
export function depthKeyProvider(key: string): SalaDepthProvider | null {
  const head = key.split("/", 1)[0];
  return head === "tmdb" || head === "rawg" ? head : null;
}

/**
 * Partes de una URL absoluta http(s), leídas a mano y no con `new URL` (que
 * resuelve `..`, quita `:443` y pasa el host a minúsculas a su manera): así
 * las reglas son las de abajo y ninguna más.
 */
const ABSOLUTE = /^(https?):\/\/([^/?#:@]+)(?::(\d*))?(\/[^?#]*)?(?:[?#].*)?$/i;
const DEFAULT_PORT: Record<string, string> = { http: "80", https: "443" };
const NEXT_IMAGE = "/_next/image?";

/**
 * La clave de los mapas de una imagen de la sala, o `null` si su proveedor no
 * tiene mapas o la URL no se entiende. Acepta también la URL relativa del
 * optimizador de Next (`/_next/image?url=…`), que envuelve la del proveedor.
 *
 * Normalización explícita:
 * - esquema y host, sin distinguir mayúsculas (se comparan en minúsculas);
 * - puerto: ninguno o el de serie (`:443` en https, `:80` en http); otro → `null`;
 * - ruta: se parte por `/` y se quitan los trozos vacíos (`//` = `/`);
 *   un trozo `.` o `..`, o con `%` u otro carácter fuera de `[A-Za-z0-9._-]` → `null`;
 * - la ruta conserva sus mayúsculas (los CDN las distinguen); la extensión
 *   (`jpg`, `jpeg`, `png`, `webp`) se acepta en mayúsculas o minúsculas;
 * - la consulta y el fragmento se ignoran.
 */
export function depthSourceKey(src: string | null | undefined): string | null {
  if (!src) return null;
  if (src.startsWith(NEXT_IMAGE)) {
    const inner = new URLSearchParams(src.slice(NEXT_IMAGE.length).split("#", 1)[0]).get("url");
    return inner && !inner.startsWith("/") ? depthSourceKey(inner) : null;
  }
  const m = ABSOLUTE.exec(src);
  if (!m) return null;
  const scheme = m[1].toLowerCase();
  const host = m[2].toLowerCase();
  const port = m[3];
  if (port !== undefined && port !== DEFAULT_PORT[scheme]) return null;
  const parts = (m[4] ?? "").split("/").filter((p) => p !== "");

  if (host === "image.tmdb.org") {
    // /t/p/{tamaño}/{archivo}
    if (parts.length !== 4 || parts[0] !== "t" || parts[1] !== "p" || !SEGMENT.test(parts[2])) return null;
    const file = cleanPath(parts.slice(3));
    return file ? `tmdb/${file}` : null;
  }

  if (host === "media.rawg.io") {
    // /media/{ruta} · /media/resize/{ancho}/-/{ruta} · /media/crop/{ancho}/{alto}/{ruta}
    if (parts[0] !== "media") return null;
    let rest = parts.slice(1);
    if (rest[0] === "resize" && /^\d+$/.test(rest[1] ?? "") && rest[2] === "-") rest = rest.slice(3);
    else if (rest[0] === "crop" && /^\d+$/.test(rest[1] ?? "") && /^\d+$/.test(rest[2] ?? "")) rest = rest.slice(3);
    const path = cleanPath(rest);
    return path ? `rawg/${path}` : null;
  }

  return null;
}
