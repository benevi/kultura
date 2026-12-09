/* eslint-disable @next/next/no-img-element -- `<img>` nativo, como el resto de
   la portada: la landing no carga el JS de next/image. */
import type { CSSProperties } from "react";
import type { LandingMedia } from "@/lib/landing/media";
import { scriptLang } from "@/lib/media/original-title";

export interface LandingDayCopy {
  title: string;
  /** Una frase por imagen, en el orden de `DAY_FORMATS` (serie, manga, juego y libro). */
  lines: string[];
}

const pct = (n: number) => `${Math.round(n * 1000) / 10}%`;
/**
 * Encuadre de cada pieza: el foco horizontal de la imagen y, en vertical,
 * como mucho el 30 %. Las piezas son apaisadas y las portadas, verticales: con
 * el foco de las ventanas (0,6 casi siempre) se veían cuerpos sin cara.
 */
const frame = (m: LandingMedia) => `${pct(m.focus[0])} ${pct(Math.min(m.focus[1], 0.3))}`;

/**
 * «Un día cualquiera» (fase 8.5 En6c, solo con `SALA_ENTRADA=1`): sustituye a
 * «Así funciona». Mosaico C1: cuatro obras a sangre en dos filas asimétricas
 * (13/11 y 11/13 mientras el respaldo sea de 640 px: como mucho 1,22×), con la
 * frase dentro de la imagen sobre un velo y el pie de la obra (título ·
 * formato · año), como en el hero. Solo `<img>`: el motor WebGL no las toca
 * (no son `.kl-win`). El libro no se recorta (biblia §2): su portada entera,
 * a su tamaño, sobre un campo oscuro hecho con su color. Las imágenes adornan
 * (`alt=""`): la obra la nombra su pie. Entrada con el `data-reveal` de las
 * demás secciones (cada pieza, escalonada).
 */
export function LandingDaySala({ day, copy, typeLabel }: { day: LandingMedia[]; copy: LandingDayCopy; typeLabel: Record<string, string> }) {
  return (
    <section className="kl-day" id="dia" aria-labelledby="kl-day">
      <h2 className="kl-display" id="kl-day" data-reveal="">{copy.title}</h2>
      <ul className="kl-day-grid" data-reveal="" data-stagger="">
        {day.map((m, i) => {
          const whole = m.format === "book";
          const meta = [typeLabel[m.type] ?? m.format, m.year].filter((x) => x !== null && x !== undefined && x !== "").join(" · ");
          return (
            <li
              key={`${m.slot}-${m.position}`}
              className={whole ? "kl-day-t is-whole" : "kl-day-t"}
              style={whole ? ({ ["--day-field" as string]: m.accent } as CSSProperties) : undefined}
            >
              <img
                className={whole ? "kl-day-cover" : "kl-day-img"}
                src={m.image}
                // Con CORS, como las demás imágenes de la portada: si la misma
                // URL sale en otra sección, el navegador la descarga una vez.
                crossOrigin="anonymous"
                alt=""
                width={m.width}
                height={m.height}
                loading="lazy"
                decoding="async"
                // En6h: van justo bajo el hero y Chrome las pedía a la vez que la imagen LCP.
                fetchPriority="low"
                style={whole ? undefined : { objectPosition: frame(m) }}
              />
              <div className="kl-day-txt">
                <p className="kl-day-line">{copy.lines[i]}</p>
                <p className="kl-day-cap">
                  <span lang={scriptLang(m.title) ?? undefined}>{m.title}</span> {meta && <span>· {meta}</span>}
                </p>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
