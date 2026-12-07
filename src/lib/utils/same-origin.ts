/**
 * ¿La petición sale de la propia web?
 *
 * - `Sec-Fetch-Site` (lo mandan todos los navegadores actuales) decide si
 *   viene: solo vale `same-origin`.
 * - Si no viene, la cabecera `Origin` (la llevan los POST de formularios y de
 *   `fetch`) tiene que ser este mismo origen.
 * - Solo con `allowReferer` (navegaciones GET, que no llevan `Origin`), vale un
 *   `Referer` de este mismo origen. Si llega `Origin`, manda él, aunque sea
 *   `null`: entonces no se mira el `Referer`.
 *
 * Sin ninguna de las tres: no. Sirve para que otra web no pueda disparar una
 * acción que cambia la sesión (CSRF de inicio de sesión).
 */
export function isSameOriginRequest(
  request: Request,
  origin: string = new URL(request.url).origin,
  { allowReferer = false }: { allowReferer?: boolean } = {}
): boolean {
  const site = request.headers.get("sec-fetch-site");
  if (site) return site === "same-origin";
  const from = request.headers.get("origin") ?? (allowReferer ? request.headers.get("referer") : null);
  if (!from || from === "null") return false;
  try {
    return new URL(from).origin === origin;
  } catch {
    return false;
  }
}
