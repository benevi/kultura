// ============================================================
// KULTURA — De dónde saca el motor 3D de la ficha la imagen para la GPU
// (fase 8.5, 3D-3a).
//
// Solo de la MISMA imagen que ya enseña la sala 2D: `SalaFichaImage` la pide
// con CORS en TMDB y RAWG (los dos CDN mandan `Access-Control-Allow-Origin`),
// así que se puede subir como textura sin ni una descarga ni una
// transformación más. Si la 2D se tuvo que pedir sin CORS (el CDN falló con
// él), no hay 3D: la sala se queda en 2D. Sin otra URL de respaldo, tampoco
// hay carrera con el reintento de `SalaFichaImage` ni coste en el optimizador.
// ============================================================

/** ¿Se puede subir esta `<img>` como textura? (en la página, cargada y pedida con CORS) */
export function imageIsTextureSafe(img: HTMLImageElement): boolean {
  return img.isConnected && img.complete && img.naturalWidth > 0 && img.crossOrigin === "anonymous";
}
