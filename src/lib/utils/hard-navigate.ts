// ============================================================
// KULTURA — Navegación completa (no la del router de Next)
//
// Para ir a una ruta de la API que responde con una redirección (el callback
// de auth): el router del cliente solo sabe ir a páginas. Aparte para que los
// tests puedan sustituirla (jsdom no navega).
// ============================================================

export function hardNavigate(url: string): void {
  window.location.assign(url)
}
