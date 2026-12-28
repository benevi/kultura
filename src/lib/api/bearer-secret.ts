// ============================================================
// KULTURA — `Authorization: Bearer <secreto>` de las rutas que solo llaman
// nuestras tareas (`/api/revalidate`, `/api/sala/depth-sources`).
// ============================================================

import { createHash, timingSafeEqual } from "node:crypto";

/** ¿Trae la petición este secreto? Se comparan los hashes: ni el contenido ni la longitud se filtran por tiempo. */
export function hasBearerSecret(headers: Headers, expected: string): boolean {
  const auth = headers.get("authorization") ?? "";
  const given = auth.startsWith("Bearer ") ? auth.slice(7).trim() : "";
  if (!given || !expected) return false;
  const a = createHash("sha256").update(given).digest();
  const b = createHash("sha256").update(expected).digest();
  return timingSafeEqual(a, b);
}
