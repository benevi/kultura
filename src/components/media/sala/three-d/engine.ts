// ============================================================
// KULTURA — Capa 3D de la sala de la ficha (fase 8.5, 3D-3a)
//
// Portado del prototipo que pasó P-3D (`proto/fase8-3-direcciones`,
// `sala3d/engine.ts`, vía `fondo`), sin lo que era del prototipo: el selector
// `?3d=`, el contador `&fps=`, `&loop=1`, `window.__kp3d`, la vía `capas`
// (sin mapas), la pieza de libro, manga y cómic, y el giroscopio (3D-3b).
//
// WebGL a pelo, sin dependencias, en UN lienzo y UN contexto, encima de la
// sala 2D: la imagen con parallax (mapa de profundidad), el velo y el título
// pintado ENTRE el fondo y la figura (máscara de primer plano). Cada letra va
// entera por detrás o entera por delante de la figura. El lienzo es
// `aria-hidden`: el `h1` del HTML sigue siendo el título (en el árbol de
// accesibilidad y seleccionable); solo su tinta se apaga mientras el lienzo
// lo pinta.
//
// Se carga con `import()` desde `SalaFicha3DGate`, que solo lo pide con la
// página ya cargada y la sala a la vista. Si no hay WebGL, la GPU es por
// software, el sombreador no compila, falta la fuente o una textura falla,
// `mountSala3D` devuelve `null` y la sala se queda en 2D. Si se pierde el
// contexto, el lienzo se retira y vuelve si el contexto se restaura.
//
// Bucle bajo demanda: solo se pinta cuando algo cambia; parado con la sala
// fuera de pantalla, la pestaña oculta o en reposo. DPR con tope (2 con
// ratón, 1,5 en pantallas táctiles) y rebajado si el p95 pasa de 24 ms. Al
// desmontar se libera todo, contexto incluido.
// ============================================================

import { compileProgram, isSoftwareRenderer, loadCorsImage, rendererName, uniformLocations } from "@/lib/gl";
import { imageIsTextureSafe } from "./texture-url";
import { titleMask, type TitleMask } from "./title-mask";
import { GYRO_GAIN, gyroAuto, gyroState, gyroTarget } from "./gyro";

export interface Sala3DOpts {
  /** La sala (`[data-sala-stage]`): de ella salen la caja y el puntero. */
  stage: HTMLElement;
  /** La imagen 2D de la sala, ya cargada. */
  img: HTMLImageElement;
  /** El texto del rótulo (`[data-sala-title-text]`). */
  text: HTMLElement;
  /** El velo de la sala (`.sala-stage-veil`). */
  veil: HTMLElement;
  /** El lienzo, ya en la página y transparente hasta el primer fotograma. */
  canvas: HTMLCanvasElement;
  /** Los mapas de `media_depth`. */
  maps: { mask: string; depth: string };
  /** `true` con el primer fotograma pintado; `false` (y el motivo) si se retira. */
  onState(on: boolean, why?: string): void;
}

export interface Sala3DStats {
  fps: number;
  p95: number;
  long: number;
  frames: number;
  dpr: number;
  renderer: string;
  texMB: number;
  cover: number;
  moving: boolean;
}

export interface Sala3DHandle {
  /** Hay deriva automática (pantalla táctil): la isla enseña el botón de pausa (WCAG 2.2.2). */
  readonly ambient: boolean;
  /** Para o reanuda el movimiento: la deriva y el giroscopio (deja de escuchar el sensor). */
  setPaused(paused: boolean): void;
  /** Volver a medir (tamaño, fuente, velo). */
  sync(): void;
  stats(): Sala3DStats;
  destroy(): void;
}

/** Lo tapado de las letras se busca por debajo de esto (título y cada línea). */
const COVER_TARGET = 0.18;
/**
 * Una letra que quedaría más tapada que esto va ENTERA por delante de la figura.
 * Más estricto que el 35 % del fundido 2D: aquí el corte lo pone la obra que
 * toque, sin que nadie lo revise, y con 35 % y 20 % salían letras rotas (la «d»
 * de «and» en Blood and Wine). Elegido mirando fichas reales a 390 y 1280 px.
 */
const CHAR_MAX_FRONT = 0.12;
const ZOOM = 1.06;
const OFF: [number, number] = [0.018, 0.012];
/** DPR del lienzo: tope con ratón y en pantallas táctiles. */
const MAX_DPR = 2;
const MAX_DPR_TOUCH = 1.5;
/** La imagen en la GPU no pasa de 1280 px de lado (plan 3D, §3). */
const MAX_TEX = 1280;
/** Ancho del fundido que el velo pone encima del título (`12cqw`, `title.css`). */
const VEIL_FADE = 0.12;

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const easeOut = (t: number) => 1 - Math.pow(1 - clamp(t, 0, 1), 3);

// ── Sombreadores ────────────────────────────────────────────
const VS = "attribute vec2 p;varying vec2 v;void main(){v=p*.5+.5;gl_Position=vec4(p,0.,1.);}";

/** Imagen con parallax + velo + título entre capas. Coordenadas en px de lienzo, origen arriba a la izquierda. */
const FS = `precision highp float;varying vec2 v;
uniform sampler2D uImg,uDep,uMat,uTitle,uShadow,uOk;
uniform vec2 uRes,uOff;uniform vec4 uBox,uFit,uTRect,uSRect;
uniform float uZoom,uTh,uScrimA,uBand,uFade,uShadowA;
uniform vec3 uInk,uScrim;
float inside(vec2 q){return step(0.,q.x)*step(0.,q.y)*step(q.x,1.)*step(q.y,1.);}
float hash(vec2 q){return fract(sin(dot(q,vec2(12.9898,78.233)))*43758.5453);}
void main(){
  vec2 px=vec2(v.x,1.-v.y)*uRes;
  vec2 b=px-uBox.xy;
  float inBox=step(0.,b.x)*step(0.,b.y)*step(b.x,uBox.z)*step(b.y,uBox.w);
  vec2 ctr=(uBox.zw*.5-uFit.xy)/uFit.zw;
  vec2 c=((b-uFit.xy)/uFit.zw-ctr)/uZoom+ctr;
  float d=texture2D(uDep,c).r;vec2 p=c-uOff*(d-.5);
  d=texture2D(uDep,p).r;p=c-uOff*(d-.5);
  d=max(d,texture2D(uDep,p).r);p=clamp(c-uOff*(d-.5),.002,.998);
  vec3 col=texture2D(uImg,p).rgb;
  vec2 e=.75/(uFit.zw*uZoom);
  float mv=(texture2D(uMat,p).r*2.+texture2D(uMat,p+e).r+texture2D(uMat,p-e).r+texture2D(uMat,p+vec2(e.x,-e.y)).r+texture2D(uMat,p+vec2(-e.x,e.y)).r)/6.;
  float occ=smoothstep(.1,.9,mv)*step(uTh,1.)*inBox;
  float fb=uBox.w-b.y;
  col=mix(col,uScrim,uScrimA*(1.-clamp((fb-uBand)/uFade,0.,1.)));
  // El título va a media profundidad: con el parallax no se desplaza (como el h1 del HTML).
  vec2 tuv=(px-uTRect.xy)/uTRect.zw;
  float ta=texture2D(uTitle,tuv).a*inside(tuv);
  occ*=clamp(texture2D(uOk,tuv).a/max(ta,.02),0.,1.)*inside(tuv)+(1.-step(.02,ta));
  vec2 suv=(px-uSRect.xy)/uSRect.zw;
  vec2 st=1.4/uSRect.zw*6.;
  float sh=(texture2D(uShadow,suv).a*2.+texture2D(uShadow,suv+vec2(st.x,0.)).a+texture2D(uShadow,suv-vec2(st.x,0.)).a+texture2D(uShadow,suv+vec2(0.,st.y)).a+texture2D(uShadow,suv-vec2(0.,st.y)).a)/6.;
  sh*=inside(suv)*uShadowA*(1.-occ);
  float t=ta*(1.-occ);
  vec3 base=col*(1.-sh)+(hash(px)-.5)*(1.5/255.);
  vec3 o=mix(base,uInk,t);
  float a=max(inBox,t+(1.-t)*sh*.8);
  o=mix(mix(vec3(0.),uInk,t/max(a,.001)),o,inBox);
  gl_FragColor=vec4(o*a,a);
}`;

// ── Utilidades ──────────────────────────────────────────────

/** Dónde cae la imagen entera en una caja con `object-fit: cover` centrado (px CSS). */
export function coverFit(ar: number, w: number, h: number) {
  const dw = Math.max(w, h * ar), dh = dw / ar;
  return { dx: (w - dw) / 2, dy: (h - dh) / 2, dw, dh };
}

/** Un color CSS cualquiera → RGBA 0-255 (lo resuelve el propio navegador en un lienzo de 1 px). */
function cssRgba(color: string): [number, number, number, number] | null {
  const c = document.createElement("canvas");
  c.width = c.height = 1;
  const ctx = c.getContext("2d", { willReadFrequently: true });
  if (!ctx) return null;
  ctx.clearRect(0, 0, 1, 1);
  ctx.fillStyle = "#000";
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, 1, 1);
  const d = ctx.getImageData(0, 0, 1, 1).data;
  return [d[0], d[1], d[2], d[3]];
}

/**
 * El color del título según el CSS. Con el lienzo puesto, la isla deja el `h1`
 * con `color: transparent` en línea; al volver a medir (giro, cambio de tamaño,
 * fuente que llega, bajada de resolución) hay que leerlo sin eso, o el título
 * del lienzo saldría negro. Se quita y se repone en el mismo paso: no se pinta.
 */
export function titleColor(text: HTMLElement): string {
  const inline = text.style.getPropertyValue("color");
  if (!inline) return getComputedStyle(text).color;
  const priority = text.style.getPropertyPriority("color");
  text.style.removeProperty("color");
  const color = getComputedStyle(text).color;
  text.style.setProperty("color", inline, priority);
  return color;
}

/**
 * El velo de la sala tal como lo pinta el CSS: el color de la paleta con su
 * opacidad y, encima, el negro fijo de la ficha (`--sala-stage-scrim`). Dos
 * capas → una sola (color y opacidad equivalentes).
 */
function readVeil(stage: HTMLElement, veil: HTMLElement): { rgb: [number, number, number]; alpha: number } | null {
  const base = cssRgba(getComputedStyle(veil).backgroundColor);
  if (!base) return null;
  const a1 = base[3] / 255;
  const scrim = stage.hasAttribute("data-sala-scrim")
    ? clamp(parseFloat(getComputedStyle(stage).getPropertyValue("--sala-stage-scrim")) || 0, 0, 1)
    : 0;
  const alpha = 1 - (1 - a1) * (1 - scrim);
  if (alpha <= 0) return { rgb: [0, 0, 0], alpha: 0 };
  const k = (a1 * (1 - scrim)) / alpha;
  return { rgb: [base[0] * k, base[1] * k, base[2] * k], alpha };
}

async function texSource(img: HTMLImageElement, cap: number): Promise<TexImageSource> {
  if (typeof createImageBitmap === "function") {
    try {
      let bmp = await createImageBitmap(img);
      const side = Math.max(bmp.width, bmp.height);
      if (side > cap) {
        const k = cap / side;
        const small = await createImageBitmap(bmp, {
          resizeWidth: Math.round(bmp.width * k),
          resizeHeight: Math.round(bmp.height * k),
          resizeQuality: "high",
        });
        bmp.close();
        bmp = small;
      }
      return bmp;
    } catch {
      // sigue con la imagen tal cual
    }
  }
  return img;
}

interface Matte {
  data: Uint8Array;
  w: number;
  h: number;
}

/** La máscara reducida a ≤ 640 px, un byte por píxel, para elegir qué letras admiten la figura delante. */
function readMatte(m: HTMLImageElement): Matte | null {
  const w = Math.min(640, m.naturalWidth);
  const h = Math.max(1, Math.round((m.naturalHeight / m.naturalWidth) * w));
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d", { willReadFrequently: true });
  if (!ctx) return null;
  ctx.drawImage(m, 0, 0, w, h);
  const px = ctx.getImageData(0, 0, w, h).data;
  const data = new Uint8Array(w * h);
  for (let i = 0; i < data.length; i++) data[i] = px[i * 4];
  return { data, w, h };
}

/**
 * Qué letras admiten la figura por delante. Una letra que quedaría tapada más
 * de CHAR_MAX_FRONT va ENTERA por delante; las demás, por detrás. Si aun así
 * el título o una línea pasan del objetivo, se sacan las letras más tapadas.
 * El corte nunca cae dentro de una figura: todo borde visible es el contorno
 * de la máscara. Exportado para las pruebas.
 */
export function pickLetters(
  mask: Pick<TitleMask, "a" | "w" | "h" | "lines" | "chars">,
  matte: Matte,
  box: { left: number; top: number; width: number; height: number; bottom: number },
  title: { left: number; top: number; bottom: number },
  fit: { dx: number; dy: number; dw: number; dh: number },
  k: number,
): { th: number; cover: number; ok: boolean[] } {
  const nc = mask.chars.length;
  const none = { th: 2, cover: 0, ok: new Array<boolean>(nc).fill(false) };
  if (title.bottom > box.bottom + 1 || title.top < box.top) return none;
  const nl = Math.max(1, mask.lines.length);
  const glyph = new Uint32Array(nc), hit = new Uint32Array(nc), line = new Uint8Array(nc);
  const cx = (box.width / 2 - fit.dx) / fit.dw, cy = (box.height / 2 - fit.dy) / fit.dh;
  const step = mask.w * mask.h > 400000 ? 2 : 1;
  mask.chars.forEach(([x0, y0, cw, ch], ci) => {
    let li = 0;
    while (li + 1 < nl && y0 >= mask.lines[li + 1] - 2) li++;
    line[ci] = li;
    for (let y = Math.max(0, y0); y < Math.min(mask.h, y0 + ch); y += step) {
      const v = ((title.top - box.top + y / k - fit.dy) / fit.dh - cy) / ZOOM + cy;
      const row = Math.min(matte.h - 1, Math.max(0, Math.floor(v * matte.h))) * matte.w;
      for (let x = Math.max(0, x0); x < Math.min(mask.w, x0 + cw); x += step) {
        if (mask.a[(y * mask.w + x) * 4 + 3] < 128) continue;
        glyph[ci]++;
        const u = ((title.left - box.left + x / k - fit.dx) / fit.dw - cx) / ZOOM + cx;
        if (matte.data[row + Math.min(matte.w - 1, Math.max(0, Math.floor(u * matte.w)))] >= 128) hit[ci]++;
      }
    }
  });
  const total = glyph.reduce((a, b) => a + b, 0);
  if (!total) return none;
  const ok = Array.from({ length: nc }, (_, i) => glyph[i] > 0 && hit[i] / glyph[i] <= CHAR_MAX_FRONT);
  const lineTotal = new Float64Array(nl);
  for (let i = 0; i < nc; i++) lineTotal[line[i]] += glyph[i];
  const over = () => {
    let all = 0;
    const per = new Float64Array(nl);
    for (let i = 0; i < nc; i++) if (ok[i]) { all += hit[i]; per[line[i]] += hit[i]; }
    if (all / total > COVER_TARGET) return -1;
    for (let li = 0; li < nl; li++) if (lineTotal[li] && per[li] / lineTotal[li] > COVER_TARGET) return li;
    return -2;
  };
  for (let guard = 0; guard < nc; guard++) {
    const li = over();
    if (li === -2) break;
    let worst = -1;
    for (let i = 0; i < nc; i++) if (ok[i] && hit[i] && (li < 0 || line[i] === li) && (worst < 0 || hit[i] > hit[worst])) worst = i;
    if (worst < 0) break;
    ok[worst] = false;
  }
  let all = 0;
  for (let i = 0; i < nc; i++) if (ok[i]) all += hit[i];
  const cover = all / total;
  if (cover < 0.004) return none;
  return { th: 0.5, cover, ok };
}

// ── Montaje ─────────────────────────────────────────────────
export async function mountSala3D(o: Sala3DOpts): Promise<Sala3DHandle | null> {
  const { stage, img, text, veil, canvas } = o;
  const fail = (why: string) => {
    o.onState(false, why);
    return null;
  };
  // Sin CORS no hay 3D (la textura es la propia imagen 2D; ver `texture-url.ts`).
  if (!imageIsTextureSafe(img)) return fail("imagen");
  if (typeof matchMedia !== "function" || typeof IntersectionObserver === "undefined") return fail("navegador");

  let gl: WebGLRenderingContext | null = null;
  try {
    gl = canvas.getContext("webgl", {
      alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false,
      failIfMajorPerformanceCaveat: true, powerPreference: "default",
    });
  } catch {
    gl = null;
  }
  if (!gl) return fail("sin webgl");
  const g = gl;
  const renderer = rendererName(g);
  const lose = () => g.getExtension("WEBGL_lose_context")?.loseContext();
  if (isSoftwareRenderer(renderer)) {
    lose();
    return fail("gpu por software");
  }

  const coarse = matchMedia("(pointer: coarse)").matches;
  let dpr = Math.min(window.devicePixelRatio || 1, coarse ? MAX_DPR_TOUCH : MAX_DPR);
  const maskK = dpr;
  let alive = true, on = false, lost = false, paused = false;
  let texBytes = 0, coverEst = 0;
  const texSize = new Map<WebGLTexture, number>();
  const drop = (t?: WebGLTexture) => {
    if (!t) return;
    texBytes -= texSize.get(t) ?? 0;
    texSize.delete(t);
    g.deleteTexture(t);
  };

  type Res = { quad: WebGLBuffer; pr: WebGLProgram; u: Record<string, WebGLUniformLocation | null>; img: WebGLTexture; dep: WebGLTexture; mat: WebGLTexture; title?: WebGLTexture; sh?: WebGLTexture; ok?: WebGLTexture };
  let res: Res | null = null;

  const tex = (src: TexImageSource, gray: boolean): WebGLTexture => {
    const t = g.createTexture();
    if (!t) throw new Error("textura");
    g.bindTexture(g.TEXTURE_2D, t);
    g.pixelStorei(g.UNPACK_ALIGNMENT, 1);
    g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    // Los mapas son grises: un byte por píxel en la GPU, no cuatro.
    const f = gray ? g.LUMINANCE : g.RGBA;
    g.texImage2D(g.TEXTURE_2D, 0, f, f, g.UNSIGNED_BYTE, src);
    const s = src as { width: number; height: number; naturalWidth?: number; naturalHeight?: number };
    const bytes = (s.naturalWidth || s.width) * (s.naturalHeight || s.height) * (gray ? 1 : 4);
    texSize.set(t, bytes);
    texBytes += bytes;
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MAG_FILTER, g.LINEAR);
    return t;
  };

  // Fuentes de las texturas (se piden una vez; sirven para rehacerlas si vuelve el contexto).
  const texCap = Math.min(MAX_TEX, g.getParameter(g.MAX_TEXTURE_SIZE) as number);
  // La proporción, de la imagen ya cargada: al girar, el navegador cambia de tamaño en el `srcset`
  // y, mientras llega el nuevo, `naturalWidth` vale 0 (la textura sigue siendo la misma).
  const imgRatio = img.naturalWidth / img.naturalHeight;
  let imgSrc: TexImageSource, depSrc: HTMLImageElement, matSrc: HTMLImageElement;
  let matte: Matte | null;
  try {
    const [a, d, m] = await Promise.all([
      texSource(img, texCap),
      loadCorsImage(o.maps.depth),
      loadCorsImage(o.maps.mask),
    ]);
    imgSrc = a;
    depSrc = d;
    matSrc = m;
    matte = readMatte(m);
    if (!matte) throw new Error("máscara");
  } catch (e) {
    lose();
    return fail(`textura: ${e instanceof Error ? e.message : "error"}`);
  }

  function build(): boolean {
    texBytes = 0;
    texSize.clear();
    try {
      const pr = compileProgram(g, VS, FS);
      const quad = g.createBuffer();
      if (!pr || !quad) return false;
      g.bindBuffer(g.ARRAY_BUFFER, quad);
      g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), g.STATIC_DRAW);
      res = { quad, pr, u: uniformLocations(g, pr), img: tex(imgSrc, false), dep: tex(depSrc, true), mat: tex(matSrc, true) };
      g.enable(g.BLEND);
      g.blendFunc(g.ONE, g.ONE_MINUS_SRC_ALPHA);
      return true;
    } catch {
      return false; // p. ej. SecurityError: la imagen no se puede usar como textura
    }
  }
  if (!build()) {
    lose();
    return fail("textura");
  }

  // ── Geometría (se mide en `measure`) ──────────────────────
  const geo = { w: 1, h: 1, box: [0, 0, 1, 1], fit: [0, 0, 1, 1], trect: [0, 0, 1, 1], srect: [0, 0, 1, 1], th: 2, ready: false };
  let tone: { scrim: [number, number, number]; alpha: number; ink: [number, number, number]; band: number; fade: number; shadow: number } | null = null;
  let maskRun = 0;
  // El título del lienzo es una copia del `h1`: si su texto cambia, ya no casa y se retira.
  const heading = text.parentElement ?? text;
  const expectedText = text.textContent ?? "";
  let stale = false;
  const textChanged = () => !text.isConnected || (text.textContent ?? "") !== expectedText;
  function retire(why: string) {
    stale = true;
    geo.ready = false;
    stop();
    turnOff(why);
  }

  async function measure() {
    if (!alive || lost || !res || stale) return;
    if (textChanged()) return retire("texto");
    const run = ++maskRun;
    const c = canvas.getBoundingClientRect();
    if (c.width < 2 || c.height < 2) return;
    const b = stage.getBoundingClientRect();
    const t = text.getBoundingClientRect();
    const v = veil.getBoundingClientRect();
    const fit = coverFit(imgRatio, b.width, b.height);
    const veilTone = readVeil(stage, veil);
    const ink = cssRgba(titleColor(text));
    const mask = await titleMask(text, maskK).catch(() => null);
    if (!alive || run !== maskRun || !res || stale) return;
    if (textChanged()) return retire("texto");
    if (!mask || !mask.exact || !veilTone || !ink || !matte) {
      // Sin la fuente real o sin poder leer el velo no se puede pintar igual que el 2D.
      geo.ready = false;
      stop();
      turnOff(!mask ? "sin medida del título" : !mask.exact ? "sin la fuente del título" : !veilTone ? "sin velo" : !ink ? "sin color del título" : "sin máscara");
      return;
    }
    geo.w = Math.max(1, Math.round(c.width * dpr));
    geo.h = Math.max(1, Math.round(c.height * dpr));
    const lum = (0.2126 * ink[0] + 0.7152 * ink[1] + 0.0722 * ink[2]) / 255;
    tone = {
      scrim: veilTone.rgb,
      alpha: veilTone.alpha,
      ink: [ink[0], ink[1], ink[2]],
      band: b.bottom - v.top,
      fade: Math.max(1, b.width * VEIL_FADE),
      shadow: lum > 0.5 ? 0.32 : 0,
    };
    geo.box = [(b.left - c.left) * dpr, (b.top - c.top) * dpr, b.width * dpr, b.height * dpr];
    geo.fit = [fit.dx * dpr, fit.dy * dpr, fit.dw * dpr, fit.dh * dpr];
    const q = dpr / maskK;
    geo.trect = [(t.left - c.left) * dpr, (t.top - c.top) * dpr, mask.w * q, mask.h * q];
    // Sombra del título: la máscara reducida a 1/6 con margen (se difumina al ampliarla).
    const pad = Math.round(30 * maskK), S = 6;
    const sc = document.createElement("canvas");
    sc.width = Math.ceil((mask.w + pad * 2) / S);
    sc.height = Math.ceil((mask.h + pad * 2) / S);
    const sx = sc.getContext("2d");
    if (sx) {
      sx.imageSmoothingQuality = "high";
      sx.drawImage(mask.canvas, pad / S, pad / S, mask.w / S, mask.h / S);
    }
    geo.srect = [geo.trect[0] - pad * q + 2 * dpr, geo.trect[1] - pad * q + 7 * dpr, sc.width * S * q, sc.height * S * q];
    const letters = pickLetters(mask, matte, b, t, fit, maskK);
    geo.th = letters.th;
    coverEst = letters.cover;
    drop(res.title);
    drop(res.sh);
    drop(res.ok);
    res.title = res.sh = res.ok = undefined;
    try {
      res.title = tex(mask.canvas, false);
      if (letters.ok.some((x) => !x)) res.ok = tex(mask.subset(letters.ok), false);
      res.sh = tex(sc, false);
    } catch {
      turnOff("textura");
      return;
    }
    geo.ready = true;
    lastDraw = "";
    wake();
  }

  // ── Estado del movimiento ─────────────────────────────────
  const m = { x: 0, y: 0, tx: 0, ty: 0, scroll: 0, tscroll: 0, wake: 0, t0: 0 };
  let visible = true, inView = true;
  let raf = 0, last = 0, lastDraw = "";
  let gyro = false;
  // Con el giroscopio activo no hay deriva: en reposo, cero fotogramas.
  const ambient = () => coarse && !paused && !gyro;

  const deltas: number[] = [];
  let long = 0, frames = 0, sinceCheck = 0;
  const stats = (): Sala3DStats => {
    const s = [...deltas].sort((a, b) => a - b);
    const mean = s.length ? s.reduce((a, b) => a + b, 0) / s.length : 0;
    return {
      fps: mean ? 1000 / mean : 0,
      p95: s.length ? s[Math.min(s.length - 1, Math.floor(s.length * 0.95))] : 0,
      long, frames, dpr, renderer,
      texMB: texBytes / 1048576, cover: coverEst, moving: raf !== 0,
    };
  };

  function draw(now: number): boolean {
    if (!res || !geo.ready || !tone || !res.title || !res.sh) return false;
    const t = (now - m.t0) / 1000;
    const wakeK = easeOut(m.wake);
    let ox = m.x, oy = m.y;
    if (ambient()) {
      ox += Math.sin(t * 0.42) * 0.55;
      oy += Math.cos(t * 0.31) * 0.35;
    }
    const key = [ox.toFixed(4), oy.toFixed(4), m.scroll.toFixed(4), wakeK.toFixed(4), geo.w, geo.h, geo.th, dpr, geo.trect.join()].join();
    if (key === lastDraw) return false;
    lastDraw = key;
    if (canvas.width !== geo.w || canvas.height !== geo.h) {
      canvas.width = geo.w;
      canvas.height = geo.h;
    }
    g.viewport(0, 0, geo.w, geo.h);
    g.clearColor(0, 0, 0, 0);
    g.clear(g.COLOR_BUFFER_BIT);
    const U = res.u;
    g.useProgram(res.pr);
    g.bindBuffer(g.ARRAY_BUFFER, res.quad);
    const loc = g.getAttribLocation(res.pr, "p");
    g.enableVertexAttribArray(loc);
    g.vertexAttribPointer(loc, 2, g.FLOAT, false, 0, 0);
    const units: [string, WebGLTexture | undefined][] = [
      ["uImg", res.img], ["uDep", res.dep], ["uMat", res.mat], ["uTitle", res.title], ["uShadow", res.sh], ["uOk", res.ok ?? res.title],
    ];
    units.forEach(([name, tx], i) => {
      g.activeTexture(g.TEXTURE0 + i);
      g.bindTexture(g.TEXTURE_2D, tx ?? null);
      g.uniform1i(U[name], i);
    });
    g.uniform2f(U.uRes, geo.w, geo.h);
    const gx = gyro ? GYRO_GAIN[0] : 1, gy = gyro ? GYRO_GAIN[1] : 1;
    g.uniform2f(U.uOff, ox * OFF[0] * gx * wakeK, (oy * OFF[1] * gy - m.scroll * 0.02) * wakeK);
    g.uniform4f(U.uBox, geo.box[0], geo.box[1], geo.box[2], geo.box[3]);
    g.uniform4f(U.uFit, geo.fit[0], geo.fit[1], geo.fit[2], geo.fit[3]);
    g.uniform4f(U.uTRect, geo.trect[0], geo.trect[1], geo.trect[2], geo.trect[3]);
    g.uniform4f(U.uSRect, geo.srect[0], geo.srect[1], geo.srect[2], geo.srect[3]);
    g.uniform1f(U.uZoom, 1 + (ZOOM - 1) * wakeK);
    g.uniform1f(U.uTh, geo.th);
    g.uniform1f(U.uScrimA, tone.alpha);
    g.uniform1f(U.uBand, tone.band * dpr);
    g.uniform1f(U.uFade, tone.fade * dpr);
    g.uniform1f(U.uShadowA, tone.shadow * wakeK);
    g.uniform3f(U.uInk, tone.ink[0] / 255, tone.ink[1] / 255, tone.ink[2] / 255);
    g.uniform3f(U.uScrim, tone.scrim[0] / 255, tone.scrim[1] / 255, tone.scrim[2] / 255);
    g.drawArrays(g.TRIANGLE_STRIP, 0, 4);
    return true;
  }

  function frame(now: number) {
    raf = 0;
    if (!alive || lost || !visible || !inView) return;
    const dt = last ? now - last : 0;
    last = now;
    if (dt > 0 && dt < 250) {
      deltas.push(dt);
      if (deltas.length > 240) deltas.shift();
      if (dt > 32) long++;
      frames++;
      sinceCheck++;
    }
    const k = 1 - Math.pow(1 - 0.085, Math.max(1, dt / 16.7));
    m.x = lerp(m.x, m.tx, k);
    m.y = lerp(m.y, m.ty, k);
    m.scroll = lerp(m.scroll, m.tscroll, Math.min(1, k * 2.4));
    if (m.wake < 1) m.wake = Math.min(1, m.wake + (dt || 16.7) / 1100);
    if (draw(now) && !on) {
      on = true;
      o.onState(true);
    }
    // Presupuesto: si el p95 pasa de 24 ms con el bucle en marcha, se baja la resolución un paso.
    if (sinceCheck >= 90) {
      sinceCheck = 0;
      if (stats().p95 > 24 && dpr > 1) {
        dpr = Math.max(1, dpr - 0.25);
        deltas.length = 0;
        void measure();
      }
    }
    const settling = Math.abs(m.tx - m.x) > 0.0006 || Math.abs(m.ty - m.y) > 0.0006 || Math.abs(m.tscroll - m.scroll) > 0.0006 || m.wake < 1;
    if (ambient() || settling) raf = requestAnimationFrame(frame);
    else last = 0; // en reposo: cero trabajo
  }
  function wake() {
    if (!raf && alive && !lost && !stale && visible && inView) {
      raf = requestAnimationFrame(frame);
    }
  }
  function stop() {
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    last = 0;
  }
  let lastWhy = "";
  function turnOff(why: string) {
    on = false;
    lastWhy = why;
    o.onState(false, why);
  }

  // ── Entradas ──────────────────────────────────────────────
  const offs: (() => void)[] = [];
  const listen = (t: EventTarget, ev: string, fn: EventListener, opt?: AddEventListenerOptions) => {
    t.addEventListener(ev, fn, opt);
    offs.push(() => t.removeEventListener(ev, fn, opt));
  };
  // Con ratón, la sala solo se mueve si se mueve el puntero (nada de `pointerdown`: no toca el INP).
  if (matchMedia("(hover: hover) and (pointer: fine)").matches) {
    listen(stage, "pointermove", ((e: PointerEvent) => {
      if (e.pointerType === "touch") return;
      const r = stage.getBoundingClientRect();
      m.tx = clamp(((e.clientX - r.left) / r.width) * 2 - 1, -1, 1);
      m.ty = clamp(((e.clientY - r.top) / r.height) * 2 - 1, -1, 1);
      wake();
    }) as EventListener, { passive: true });
    listen(stage, "pointerleave", () => {
      m.tx = 0;
      m.ty = 0;
      wake();
    }, { passive: true });
  }
  // ── Giroscopio (3D-3b), automático y sin botón ──────────────
  // Solo en táctil y donde el navegador da la orientación sin pedir permiso
  // (Android; en iOS no se pide nada, no llegan lecturas y queda la deriva). Hasta
  // la primera lectura con datos sigue la deriva; sin lecturas, nada cambia.
  // Se escucha solo con la sala en marcha: fuera al pausar, con la pestaña
  // oculta y al desmontar. La inclinación solo se convierte en `m.tx`/`m.ty`.
  const gs = gyroState();
  const gyroOk = coarse && gyroAuto();
  let listening = false;
  const onOrient = ((e: DeviceOrientationEvent) => {
    const target = gyroTarget(gs, e.beta, e.gamma, screen.orientation?.angle ?? 0, performance.now());
    if (!target || paused) return;
    if (!gyro) lastDraw = "";
    gyro = true; // con sensor, se para la deriva
    [m.tx, m.ty] = target;
    wake();
  }) as EventListener;
  const syncGyro = () => {
    const want = gyroOk && alive && !paused && visible;
    if (want === listening) return;
    listening = want;
    if (want) {
      gs.c0 = null; // se recentra en la postura de ahora
      window.addEventListener("deviceorientation", onOrient, { passive: true });
    } else {
      window.removeEventListener("deviceorientation", onOrient);
      gyro = false;
      m.tx = 0;
      m.ty = 0;
    }
  };
  offs.push(() => {
    window.removeEventListener("deviceorientation", onOrient);
    listening = false;
  });

  const onScroll = () => {
    const r = stage.getBoundingClientRect();
    m.tscroll = clamp(-r.top / Math.max(1, r.height), 0, 1);
    wake();
  };
  listen(window, "scroll", onScroll, { passive: true });
  listen(document, "visibilitychange", () => {
    visible = document.visibilityState === "visible";
    syncGyro();
    if (visible) wake();
    else stop();
  });
  const io = new IntersectionObserver((es) => {
    inView = es[es.length - 1].isIntersecting;
    if (inView) wake();
    else stop();
  });
  io.observe(stage);
  offs.push(() => io.disconnect());
  let syncRaf = 0;
  const sync = () => {
    cancelAnimationFrame(syncRaf);
    syncRaf = requestAnimationFrame(() => void measure());
  };
  if (typeof ResizeObserver !== "undefined") {
    let first = true;
    const ro = new ResizeObserver(() => {
      if (first) first = false;
      else sync();
    });
    ro.observe(stage);
    // El `h1` puede cambiar de tamaño sin que cambie la sala (fuente que llega, zoom del texto).
    ro.observe(text);
    offs.push(() => ro.disconnect());
  }
  if (typeof MutationObserver !== "undefined") {
    const mo = new MutationObserver(() => (textChanged() ? retire("texto") : sync()));
    mo.observe(heading, { characterData: true, childList: true, subtree: true });
    offs.push(() => mo.disconnect());
  }
  if (document.fonts) listen(document.fonts, "loadingdone", sync);

  // Pérdida de contexto: se retira el lienzo (queda el 2D) y, si vuelve, se rehace todo.
  listen(canvas, "webglcontextlost", (e) => {
    e.preventDefault();
    lost = true;
    res = null;
    geo.ready = false;
    stop();
    turnOff("contexto perdido");
  });
  listen(canvas, "webglcontextrestored", () => {
    lost = false;
    if (build()) void measure();
  });

  visible = document.visibilityState === "visible";
  m.t0 = performance.now();
  onScroll();
  function destroy() {
    if (!alive) return;
    alive = false;
    stop();
    cancelAnimationFrame(syncRaf);
    offs.forEach((fn) => fn());
    const r = res as Res | null;
    if (r) {
      for (const t of [r.img, r.dep, r.mat, r.title, r.sh, r.ok]) drop(t);
      g.deleteProgram(r.pr);
      g.deleteBuffer(r.quad);
      res = null;
    }
    (imgSrc as ImageBitmap).close?.();
    lose();
  }

  await measure();
  // La primera medida no salió (sin la fuente real, sin velo, texto cambiado, lienzo sin tamaño):
  // fuera todo, contexto y oyentes incluidos, y la sala se queda en 2D.
  if (!geo.ready) {
    destroy();
    return fail(lastWhy || "medida");
  }
  syncGyro();

  return {
    ambient: coarse,
    setPaused(p) {
      paused = p;
      syncGyro();
      lastDraw = "";
      wake();
    },
    sync,
    stats,
    destroy,
  };
}
