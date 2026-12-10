/* eslint-disable @next/next/no-img-element -- `<img>` nativo a propósito: la
   landing no carga el JS de next/image, y cada imagen la sustituye WebGL. */
import type { HTMLAttributes, ReactNode } from "react";
import { preconnect } from "react-dom";
import type { LandingMedia } from "@/lib/landing/media";
import type { LandingScenes } from "@/lib/landing/scenes";
import type { FaqItem } from "@/lib/landing/faq";
import type { HeroScene } from "./engine";
import { sceneColors } from "@/lib/landing/scene-color";
import { LandingMotion } from "./LandingMotion";
import { LandingFooter, type LandingFooterCopy } from "./LandingFooter";
import { LandingSalaHeader } from "./LandingSalaHeader";
import { LandingWord } from "./LandingWord";
import { LandingDaySala, type LandingDayCopy } from "./LandingDaySala";
import { SalaLogo } from "@/components/sala/SalaLogo";
import { CONTENIDO, TEXTO, salaButtonClasses } from "@/components/sala/sala-button-classes";
import { CLASES as SALA_LINK, TEXTO_SUELTO } from "@/components/sala/sala-link-classes";
import { cn } from "@/lib/utils/index";
import { scriptLang } from "@/lib/media/original-title";
import "./landing.css";

/** Las siete columnas de la comparativa, en orden. */
export const COMPARE_FORMATS = ["movie", "tv", "anime", "manga", "game", "book", "comic"] as const;
type CompareFormat = (typeof COMPARE_FORMATS)[number];
/** Qué formato cubre cada app (el suyo principal). */
const APPS: [string, CompareFormat[]][] = [
  ["KULTURA", [...COMPARE_FORMATS]],
  ["Letterboxd", ["movie"]],
  ["Trakt", ["movie", "tv"]],
  ["MyAnimeList", ["anime", "manga"]],
  ["Goodreads", ["book"]],
  ["Backloggd", ["game"]],
];

export interface LandingCopy {
  locale: "es" | "en";
  nav: { label: string; features: string; faq: string; login: string };
  hero: { lead: string; cta: string; demo?: string; scenes: string; pause: string; play: string };
  features: {
    title: string;
    items: { title: string; desc: string }[];
    hold: string;
    holdLabel: string;
    friendNow: string;
  };
  how: { title: string; steps: { title: string; desc: string }[]; status: string };
  /** «Un día cualquiera» (En6c): solo lo pinta la portada en «Sala». */
  day: LandingDayCopy;
  compare: { title: string; sub: string; app: string; yes: string; no: string; note: string; formats: Record<CompareFormat, string>; short: Record<CompareFormat, string> };
  /** Frase del cierre (En6d): solo la pinta la portada en «Sala». */
  closing: { lead: string };
  faq: { title: string; items: FaqItem[] };
  footer: Omit<LandingFooterCopy, "attribution">;
  /** Pie de proveedores de datos (ya renderizado en el servidor). */
  attribution: ReactNode;
  /** «Película», «Serie»… para el pie de cada escena de la portada. */
  typeLabel: Record<string, string>;
}

const pct = (n: number) => `${Math.round(n * 1000) / 10}%`;

/** Origen de una URL absoluta; `null` si es relativa (las de respaldo, en `public/`). */
export function originOf(url: string): string | null {
  if (!/^https?:\/\//.test(url)) return null;
  try {
    return new URL(url).origin;
  } catch {
    return null;
  }
}

/** Ventana con chaflán: la imagen plana ya en el HTML; WebGL la sustituye. */
function Win({
  m,
  className = "",
  alt,
  children,
  ...rest
}: {
  m: LandingMedia;
  className?: string;
  alt?: LandingMedia;
  children?: ReactNode;
} & Pick<HTMLAttributes<HTMLDivElement>, "role" | "tabIndex" | "aria-pressed" | "aria-label" | "aria-describedby"> & {
  "data-how"?: string;
}) {
  const altData = alt
    ? { "data-altimg": alt.image, "data-altdepth": alt.depth, "data-altw": alt.width, "data-alth": alt.height }
    : {};
  return (
    <div
      className={`kl-win ${className}`}
      data-img={m.image}
      data-depth={m.depth}
      data-w={m.width}
      data-h={m.height}
      data-fx={m.focus[0]}
      data-fy={m.focus[1]}
      {...altData}
      {...rest}
    >
      <img
        className="kl-ph"
        src={m.image}
        crossOrigin="anonymous"
        alt=""
        width={m.width}
        height={m.height}
        loading="lazy"
        decoding="async"
        style={{ objectPosition: `${pct(m.focus[0])} ${pct(m.focus[1])}` }}
      />
      {alt && (
        <img
          className="kl-ph kl-alt"
          src={alt.image}
          crossOrigin="anonymous"
          alt=""
          width={alt.width}
          height={alt.height}
          loading="lazy"
          decoding="async"
          style={{ objectPosition: `${pct(alt.focus[0])} ${pct(alt.focus[1])}` }}
        />
      )}
      {children}
    </div>
  );
}

/** Texto de un botón de «Sala» (enlace con aspecto de botón). */
function salaLabel(text: string) {
  return (
    <span className={CONTENIDO}>
      <span className={TEXTO}>{text}</span>
    </span>
  );
}

/**
 * Portada pública (rediseño v2): toda la página en HTML del servidor + una isla WebGL.
 * `sala` (En5a, `SALA_ENTRADA=1`): la misma página alineada con «Sala»:
 * tintas y fondo, esquinas rectas (también las que pinta WebGL, `--kl-cut`),
 * foco de 3 px, botones, cabecera y pie (estos dos ya con el texto de «Sala»).
 * En5b: la palabra del hero y la del pie son el trazado del logo D1, el texto
 * va en Instrument Sans y los `h2` en Anybody (todo en `landing.css`).
 */
export function Landing({ scenes, copy, base, sala = false }: { scenes: LandingScenes; copy: LandingCopy; base: string; sala?: boolean }) {
  const { locale } = copy;
  const heroScenes: HeroScene[] = scenes.hero.map((m) => ({
    image: m.image,
    depth: m.depth,
    w: m.width,
    h: m.height,
    th: m.threshold,
    fx: m.focus[0],
    fy: m.focus[1],
    layered: m.layered,
    accent: m.accent,
    caption: m.title,
    captionLang: scriptLang(m.title) ?? undefined,
    meta: ["", copy.typeLabel[m.type] ?? m.format, m.year].filter((x) => x !== null && x !== undefined).join(" · ").trim(),
  }));
  const first = heroScenes[0];
  // A25 (En0i): la imagen LCP sale del Storage de Supabase (otro origen):
  // abrir la conexión mientras llega el HTML. Solo en la portada, que es la
  // única página que pide imágenes ahí. Con CORS, como las texturas de WebGL
  // (engine.ts) y los <img> de abajo: una sola conexión y una sola descarga.
  const lcpOrigin = originOf(first.image);
  if (lcpOrigin) preconnect(lcpOrigin, { crossOrigin: "anonymous" });
  // La primera tarjeta es «Biblioteca personal»; con «Sala» (En6d), «Calendario», con la misma imagen.
  const [fLibrary, fAi, fFriends, fLists] = scenes.feature;
  // Lo que «está viendo» Lucía al mantener pulsado: una de los pasos (no se repite en la tarjeta).
  const friendAlt = scenes.step[1];
  const friendNow = copy.features.friendNow.replace("{title}", friendAlt.title);
  const href = (p: string) => `${base}${p}`;
  // A5: fondo y tinta de «Crear cuenta» por contraste (≥ 4,5:1), ya en el HTML.
  const btn = sceneColors(first.accent);

  // En6d: con «Sala» sale de la escena fijada (rejilla de 4 a 1440, carril a
  // 390) y el `h2` entra con `data-reveal`. Las tarjetas no: sus ventanas las
  // pinta WebGL, que no sigue la opacidad. Sin «Sala», el HTML de hoy.
  const inside = (
    <section className="kl-inside" id="dentro" aria-labelledby="kl-in">
      <div className="kl-pin">
        <h2 className="kl-display" id="kl-in" {...(sala ? { "data-reveal": "" } : {})}>{copy.features.title}</h2>
        {/* A31: en móvil el carril se desliza; con el foco, también con las flechas. */}
        <ul className="kl-rail" tabIndex={0} aria-labelledby="kl-in">
          <li className="kl-card">
            <Win m={fLibrary} />
            <h3 className="kl-display">{copy.features.items[0].title}</h3>
            <p>{copy.features.items[0].desc}</p>
          </li>
          <li className="kl-card">
            <Win m={fAi} />
            <h3 className="kl-display">{copy.features.items[1].title}</h3>
            <p>{copy.features.items[1].desc}</p>
          </li>
          <li className="kl-card">
            {/* A6: el chaflán (`clip-path`) de la ventana recortaría el
                anillo de foco; lo dibuja este envoltorio, que no recorta.
                A21: el nombre empieza por lo que se ve («Mantén pulsado»);
                lo que aparece lo anuncia una región FUERA del botón (dentro
                no la leen todos los lectores), que es también su descripción. */}
            <div className="kl-hold-wrap">
              <Win
                m={fFriends}
                alt={friendAlt}
                className="kl-holdable"
                tabIndex={0}
                role="button"
                aria-pressed={false}
                aria-label={copy.features.holdLabel}
                aria-describedby="kl-who-live"
              >
                <span className="kl-who" aria-hidden="true">
                  {friendNow}
                </span>
                <span className="kl-ring" aria-hidden="true">
                  <svg viewBox="0 0 20 20"><circle className="bgc" cx="10" cy="10" r="8" /><circle className="fc" cx="10" cy="10" r="8" /></svg>
                  {copy.features.hold}
                </span>
              </Win>
              <span className="kl-sr" id="kl-who-live" aria-live="polite" data-text={friendNow} />
            </div>
            <h3 className="kl-display">{copy.features.items[2].title}</h3>
            <p>{copy.features.items[2].desc}</p>
          </li>
          <li className="kl-card">
            <Win m={fLists} />
            <h3 className="kl-display">{copy.features.items[3].title}</h3>
            <p>{copy.features.items[3].desc}</p>
          </li>
        </ul>
      </div>
    </section>
  );

  // En6e: la misma tabla con y sin «Sala»; con «Sala» va dentro de su región.
  const matrix = (
    <table className="kl-matrix">
      <caption className="kl-fine">{copy.compare.note}</caption>
      <thead>
        <tr>
          <th scope="col">{copy.compare.app}</th>
          {COMPARE_FORMATS.map((f) => (
            <th scope="col" key={f}>
              <span className="lg">{copy.compare.formats[f]}</span>
              <span className="sh" aria-hidden="true">{copy.compare.short[f]}</span>
            </th>
          ))}
        </tr>
      </thead>
      <tbody data-reveal="" data-stagger="">
        {APPS.map(([name, has], i) => (
          <tr key={name} className={i === 0 ? "is-us" : undefined}>
            <th scope="row" className="kl-display">{name}</th>
            {COMPARE_FORMATS.map((f) => (
              <td key={f}>
                {has.includes(f) ? (
                  <span className="kl-dot" role="img" aria-label={copy.compare.yes} />
                ) : (
                  <span className="kl-no" role="img" aria-label={copy.compare.no} />
                )}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );

  return (
    <div
      className={sala ? "kl is-sala" : "kl"}
      // Siempre en oscuro ([Q16]): los tokens de «Sala» de este tema.
      data-theme={sala ? "dark" : undefined}
      style={{
        ["--scene" as string]: first.accent,
        ["--scene-btn" as string]: btn.bg,
        ["--scene-ink" as string]: btn.ink,
      }}
    >
      <div className="kl-intro" aria-hidden="true">
        {sala ? (
          // En5b: el destello lleva el logotipo entero (bloque + palabra).
          <span><SalaLogo height={24} /></span>
        ) : (
        <span className="kl-display">KULTURA</span>
        )}
      </div>
      <LandingMotion scenes={heroScenes} />

      {sala ? (
        <LandingSalaHeader home={href("")} copy={copy.nav} signUp={copy.hero.cta} />
      ) : (
      <header className="kl-top">
        <a className="kl-brand kl-display" href={href("")}>
          KULTURA
        </a>
        <nav aria-label={copy.nav.label}>
          <a className="hide-m" href="#dentro">{copy.nav.features}</a>
          <a className="hide-m" href="#preguntas">{copy.nav.faq}</a>
          <a href={href("/login?mode=login")}>{copy.nav.login}</a>
        </nav>
      </header>
      )}

      <main className="kl-main" id="main">
        <section className="kl-stage" aria-labelledby="kl-h1">
          <img
            className="kl-ph"
            src={first.image}
            // Con CORS, como la textura de WebGL: el navegador la descarga una vez.
            crossOrigin="anonymous"
            alt=""
            width={first.w}
            height={first.h}
            fetchPriority="high"
            decoding="async"
            style={{ objectPosition: `${pct(first.fx)} ${pct(first.fy)}` }}
          />
          <canvas className="kl-bg" aria-hidden="true" />
          {/* A39: la promesa va dentro del `h1` para quien usa lector; a la
              vista ya está en el párrafo de abajo (que el lector se salta). */}
          {sala ? (
            // En5b ([Q4]): la palabra del logo D1 en trazado (sin fuente);
            // el lector lee el texto, igual que hoy.
            <h1 className="kl-word" id="kl-h1">
              <LandingWord />
              <span className="kl-sr">KULTURA: {copy.hero.lead}</span>
            </h1>
          ) : (
          <h1 className="kl-word kl-display" id="kl-h1">
            <span>KULTURA</span>
            <span className="kl-sr">: {copy.hero.lead}</span>
          </h1>
          )}
          <canvas className="kl-fg" aria-hidden="true" />
          <div className="kl-hero-foot">
            <div>
              <p className="kl-lead kl-sub" aria-hidden="true">{copy.hero.lead}</p>
              <div className="kl-actions">
                {sala ? (
                  // El color de la escena (A5, ≥ 4,5:1) sobre el botón de «Sala» (`.kl-scene-btn`).
                  <a className={salaButtonClasses("primary", "kl-scene-btn")} href={href("/login?mode=register")}>
                    {salaLabel(copy.hero.cta)}
                  </a>
                ) : (
                <a className="kl-btn is-scene" href={href("/login?mode=register")}>
                  {copy.hero.cta}
                </a>
                )}
                {copy.hero.demo && (
                  // E-DEMO: formulario POST (cambia la sesión; un GET lo dispararía una precarga).
                  <form action="/api/auth/demo" method="post">
                    <input type="hidden" name="locale" value={locale} />
                    {sala ? (
                      <button type="submit" className={cn(SALA_LINK.standalone, "text-sala-ink")}>
                        <span className={TEXTO_SUELTO}>{copy.hero.demo}</span>
                      </button>
                    ) : (
                    <button type="submit" className="kl-link">
                      {copy.hero.demo}
                    </button>
                    )}
                  </form>
                )}
              </div>
            </div>
            <div className="kl-hero-side">
              <p className="kl-cap">
                {first.captionLang ? <span lang={first.captionLang}>{first.caption}</span> : first.caption} <span className="f">{first.meta}</span>
              </p>
              {/* A19: el pie visible no se anuncia (cambia solo cada 7 s); esta
                  región sí, y el motor solo la rellena cuando alguien elige una escena. */}
              <span className="kl-sr" data-cap-live aria-live="polite" />
              {heroScenes.length > 1 && (
                <div className="kl-segs" role="group" aria-label={copy.hero.scenes}>
                  {heroScenes.map((s, i) => (
                    // El nombre sale del texto oculto (no de `aria-label`) para que el
                    // título lleve su `lang`. `<i>` va primero: el motor lo busca así.
                    <button key={s.image} type="button" data-i={i} aria-current={i === 0}>
                      <i />
                      <span className="kl-sr">
                        {s.captionLang ? <span lang={s.captionLang}>{s.caption}</span> : s.caption}
                      </span>
                    </button>
                  ))}
                  <button
                    type="button"
                    className="kl-pause"
                    aria-label={copy.hero.pause}
                    data-pause={copy.hero.pause}
                    data-play={copy.hero.play}
                  >
                    <span data-icon="pause"><svg viewBox="0 0 14 14" aria-hidden="true"><path d="M2 1h3.5v12H2zM8.5 1H12v12H8.5z" /></svg></span>
                    <span data-icon="play" hidden><svg viewBox="0 0 14 14" aria-hidden="true"><path d="M3 1l10 6-10 6z" /></svg></span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </section>

        {!sala && inside}

        {sala ? (
          // En6c: «Un día cualquiera» (mosaico C1) en lugar de «Así funciona».
          <LandingDaySala day={scenes.day} copy={copy.day} typeLabel={copy.typeLabel} />
        ) : (
          <section className="kl-how" id="funciona" aria-labelledby="kl-how">
            <div className="kl-how-left">
              <Win m={scenes.step[0]} data-how="">
                <div className="kl-chip">
                  <span>{copy.how.status}</span>
                  <span>9</span>
                </div>
              </Win>
            </div>
            <div>
              <h2 className="kl-display" id="kl-how" data-reveal="">{copy.how.title}</h2>
              <ol className="kl-steps">
                {copy.how.steps.map((s, i) => (
                  <li key={s.title} className="kl-step" data-img={scenes.step[i].image} data-chip={i === 1 ? "" : undefined}>
                    <Win m={scenes.step[i]} className="kl-m-win">
                      {i === 1 && (
                        <div className="kl-chip">
                          <span>{copy.how.status}</span>
                          <span>9</span>
                        </div>
                      )}
                    </Win>
                    <h3 className="kl-display">{s.title}</h3>
                    <p>{s.desc}</p>
                  </li>
                ))}
              </ol>
            </div>
          </section>
        )}

        <section className="kl-vs" id="comparativa" aria-labelledby="kl-vs">
          <h2 className="kl-display" id="kl-vs" data-reveal="">{copy.compare.title}</h2>
          <p data-reveal="">{copy.compare.sub}</p>
          {/* En6e: con «Sala» las celdas no bajan de 14 px y a 320 px la tabla no cabe;
              se desplaza en su propia región, con nombre y parada de teclado (1.4.10). */}
          {sala ? (
            <div className="kl-matrix-wrap" role="region" aria-labelledby="kl-vs" tabIndex={0}>
              {matrix}
            </div>
          ) : (
            matrix
          )}
        </section>

        {/* En6d: con «Sala», «Lo que hay dentro» va después de la comparativa. */}
        {sala && inside}

        <section className="kl-faq" id="preguntas" aria-labelledby="kl-faq">
          <h2 className="kl-display" id="kl-faq" data-reveal="">{copy.faq.title}</h2>
          <div data-reveal="" data-stagger="">
            {copy.faq.items.map((it) => (
              <details key={it.key}>
                <summary className="kl-sub">
                  {it.q}
                  <i aria-hidden="true" />
                </summary>
                <p>{it.a}</p>
              </details>
            ))}
          </div>
        </section>

        {/* A33: tras las preguntas, la misma acción que arriba. En tinta sobre
            fondo (no con el color de la escena), que siempre pasa el contraste. */}
        <div className="kl-closing kl-actions" data-reveal="">
          {sala ? (
            <>
            <h2 className="kl-display kl-closing-lead">{copy.closing.lead}</h2>
            <a className={salaButtonClasses("primary")} href={href("/login?mode=register")}>
              {salaLabel(copy.hero.cta)}
            </a>
            </>
          ) : (
          <a className="kl-btn" href={href("/login?mode=register")}>
            {copy.hero.cta}
          </a>
          )}
        </div>
      </main>

      <LandingFooter copy={{ ...copy.footer, attribution: copy.attribution }} base={base} bigWord sala={sala} />
    </div>
  );
}
