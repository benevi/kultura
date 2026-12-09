// ============================================================
// KULTURA — Utilidades de WebGL sin librerías (fase 8.5, 3D-3a)
//
// Lo común entre el motor de la portada (`components/landing/engine.ts`) y el
// de la sala de la ficha (`components/media/sala/three-d/engine.ts`): cargar
// una imagen con CORS (una promesa por URL), reconocer la GPU por software y
// compilar un programa. La portada aún tiene su copia: pasarla a usar esto es
// un PR aparte, para no cambiar su comportamiento en este.
// ============================================================

/**
 * GPU por software (SwiftShader, llvmpipe…): pintar a cada fotograma bloquearía
 * el hilo principal, así que se queda la imagen plana.
 */
export function isSoftwareRenderer(name: string): boolean {
  return /swiftshader|llvmpipe|softpipe|software|basic render/i.test(name);
}

/** El nombre de la GPU (sin máscara si el navegador lo da). */
export function rendererName(gl: WebGLRenderingContext): string {
  const info = gl.getExtension("WEBGL_debug_renderer_info");
  return String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER) ?? "");
}

/** Programa con un sombreador de vértices y uno de fragmentos, o `null` si no compila o no enlaza. */
export function compileProgram(gl: WebGLRenderingContext, vs: string, fs: string): WebGLProgram | null {
  const shader = (type: number, src: string) => {
    const s = gl.createShader(type);
    if (!s) return null;
    gl.shaderSource(s, src);
    gl.compileShader(s);
    return s;
  };
  const a = shader(gl.VERTEX_SHADER, vs);
  const b = shader(gl.FRAGMENT_SHADER, fs);
  const pr = gl.createProgram();
  if (!a || !b || !pr) return null;
  gl.attachShader(pr, a);
  gl.attachShader(pr, b);
  gl.linkProgram(pr);
  gl.deleteShader(a);
  gl.deleteShader(b);
  if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) {
    gl.deleteProgram(pr);
    return null;
  }
  return pr;
}

/** Ubicación de cada uniforme activo de un programa, por su nombre. */
export function uniformLocations(gl: WebGLRenderingContext, pr: WebGLProgram): Record<string, WebGLUniformLocation | null> {
  const out: Record<string, WebGLUniformLocation | null> = {};
  const n = gl.getProgramParameter(pr, gl.ACTIVE_UNIFORMS) as number;
  for (let i = 0; i < n; i++) {
    const info = gl.getActiveUniform(pr, i);
    if (info) out[info.name] = gl.getUniformLocation(pr, info.name);
  }
  return out;
}

/** Cargas en curso: solo deduplican mientras cargan (la imagen ya cargada no se guarda aquí). */
const loading = new Map<string, Promise<HTMLImageElement>>();

/**
 * Una imagen pedida con CORS (para poder subirla como textura). Dos peticiones
 * a la vez de la misma URL comparten la carga; al terminar (bien o mal) se
 * olvida, así que nada queda retenido después de desmontar.
 */
export function loadCorsImage(src: string): Promise<HTMLImageElement> {
  let p = loading.get(src);
  if (!p) {
    p = new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.decoding = "async";
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error("imagen"));
      img.src = src;
    });
    const forget = () => loading.delete(src);
    p.then(forget, forget);
    loading.set(src, p);
  }
  return p;
}

/** Solo para las pruebas: cuántas cargas hay en curso. */
export function pendingCorsImages(): number {
  return loading.size;
}
