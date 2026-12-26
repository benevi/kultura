// ============================================================
// KULTURA — Plantilla de tarjeta para compartir (OG) en «Sala» (fase 8.5, M1).
// `SalaSiteCard` aún no la usa ninguna ruta; `SalaCoversCard`, las tarjetas de
// /u (lista, perfil y nota) detrás de `SALA_MARCA` (`salaTarjetasEnabled`).
//
// 1200×630, fondo de «Sala» de noche, el logotipo en trazados (no depende de
// la fuente), el titular en Anybody 800 y el lema en Instrument Sans. A la
// derecha, la imagen que pase quien la use (p. ej. la portada de una obra con
// `posterDataUri`); sin imagen, un campo del color del panel. El rasterizador
// de next/og no entiende OKLCH ni variables CSS: van los hex de los tokens.
// ============================================================

import { ImageResponse } from "next/og";
import { fontsOption, loadFont } from "@/lib/og/brand";
import { SALA_COLOR } from "@/lib/design/sala-tokens";
import { SALA_LOGO_HEIGHT, SALA_LOGOTYPE_WIDTH, SALA_SYMBOL_PATH, SALA_WORD_PATH } from "@/lib/brand/sala-logo";

export const SALA_OG_SIZE = { width: 1200, height: 630 } as const;

const DARK = SALA_COLOR.dark;

/** Las fuentes de la tarjeta, recortadas a su texto. Sin red, satori usa la suya. */
export async function salaCardFonts(title: string, lema: string) {
  const fonts = await Promise.all([loadFont("Anybody", 800, title.toUpperCase()), loadFont("Instrument+Sans", 500, lema)]);
  return fonts.filter((f) => f !== null);
}

/** El logotipo como elemento de satori, a `height` px de alto. */
export function SalaLogotype({ height, color = DARK.ink }: { height: number; color?: string }) {
  const width = Math.round((height * SALA_LOGOTYPE_WIDTH) / SALA_LOGO_HEIGHT);
  return (
    <svg width={width} height={height} viewBox={`0 0 ${SALA_LOGOTYPE_WIDTH} ${SALA_LOGO_HEIGHT}`}>
      <path fill={color} fillRule="evenodd" d={SALA_SYMBOL_PATH} />
      <path fill={color} d={SALA_WORD_PATH} />
    </svg>
  );
}

export interface SalaSiteCardProps {
  /** Titular (va en caja alta). */
  title: string;
  /** Lema corto debajo. */
  lema: string;
  /** Imagen de la derecha (data URI o URL absoluta); sin ella, campo de color. */
  image?: string | null;
}

export function SalaSiteCard({ title, lema, image }: SalaSiteCardProps) {
  return (
    <div style={{ width: "100%", height: "100%", display: "flex", background: DARK.background, color: DARK.ink }}>
      <div
        style={{
          width: 600,
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "64px 56px",
        }}
      >
        <SalaLogotype height={64} />
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div
            style={{
              fontFamily: "Anybody",
              fontWeight: 800,
              fontSize: 64,
              lineHeight: 0.98,
              textTransform: "uppercase",
            }}
          >
            {title}
          </div>
          <div style={{ fontFamily: "Instrument Sans", fontWeight: 500, fontSize: 26, color: DARK.inkSecondary, marginTop: 18 }}>
            {lema}
          </div>
        </div>
      </div>
      {image ? (
        // eslint-disable-next-line @next/next/no-img-element -- satori pinta <img>, no next/image
        <img src={image} alt="" width={600} height={630} style={{ objectFit: "cover" }} />
      ) : (
        <div style={{ width: 600, height: "100%", background: DARK.panel }} />
      )}
    </div>
  );
}

// ------------------------------------------------------------
// Tarjetas de /u: una lista, un perfil o la nota de una obra.
// Texto a la izquierda y hasta cuatro portadas enteras (2:3, sin recortar) a
// la derecha: una llena la columna; de dos a cuatro, en cuadrícula de 2×2.
// ------------------------------------------------------------

const COVERS_W = 420;
const COVERS_H = SALA_OG_SIZE.height;
const TEXT_W = SALA_OG_SIZE.width - COVERS_W;
const PADDING = 56;

/** Ancho aproximado de una mayúscula de Anybody 800, en em. */
const CAP_EM = 0.74;

/** Cuerpo del titular: menor cuanto más largo, y que la palabra más larga quepa en la columna. */
export function salaCardTitleSize(title: string): number {
  const base = title.length <= 14 ? 96 : title.length <= 30 ? 76 : title.length <= 60 ? 60 : 46;
  const longest = Math.max(1, ...title.split(/\s+/).map((w) => w.length));
  return Math.min(base, Math.floor((TEXT_W - 2 * PADDING) / (longest * CAP_EM)));
}

export interface SalaCoversCardProps {
  title: string;
  /** Líneas debajo del titular (de quién es, cuántos títulos). */
  lines: string[];
  /** Portadas como data URI; `null`, un hueco del color del panel. */
  covers: Array<string | null>;
}

export function SalaCoversCard({ title, lines, covers }: SalaCoversCardProps) {
  const single = covers.length <= 1;
  const cells = single ? [covers[0] ?? null] : Array.from({ length: 4 }, (_, i) => covers[i] ?? null);
  const w = single ? COVERS_W : COVERS_W / 2;
  const h = single ? COVERS_H : COVERS_H / 2;
  return (
    <div style={{ width: "100%", height: "100%", display: "flex", background: DARK.background, color: DARK.ink }}>
      <div
        style={{
          width: TEXT_W,
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: PADDING,
        }}
      >
        <SalaLogotype height={56} />
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div
            style={{
              display: "flex",
              fontFamily: "Anybody",
              fontWeight: 800,
              fontSize: salaCardTitleSize(title),
              lineHeight: 1,
              textTransform: "uppercase",
            }}
          >
            {title}
          </div>
          {lines.filter(Boolean).map((line, i) => (
            <div
              key={i}
              style={{
                display: "flex",
                fontFamily: "Instrument Sans",
                fontWeight: 500,
                fontSize: 30,
                color: DARK.inkSecondary,
                marginTop: i === 0 ? 24 : 8,
              }}
            >
              {line}
            </div>
          ))}
        </div>
      </div>
      <div style={{ width: COVERS_W, height: "100%", display: "flex", flexWrap: "wrap", background: DARK.panel }}>
        {cells.map((src, i) =>
          src ? (
            // eslint-disable-next-line @next/next/no-img-element -- satori pinta <img>, no next/image
            <img key={i} src={src} alt="" width={w} height={h} style={{ objectFit: "cover" }} />
          ) : (
            <div key={i} style={{ width: w, height: h, background: DARK.panel }} />
          )
        )}
      </div>
    </div>
  );
}

/** La respuesta entera de una tarjeta de /u, con sus fuentes y la caché que diga quien la usa. */
export async function salaCoversResponse(props: SalaCoversCardProps, cacheControl: string): Promise<ImageResponse> {
  const fonts = await salaCardFonts(props.title, props.lines.join(""));
  return new ImageResponse(<SalaCoversCard {...props} />, {
    ...SALA_OG_SIZE,
    ...fontsOption(fonts),
    headers: { "cache-control": cacheControl },
  });
}
