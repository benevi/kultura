/* eslint-disable @next/next/no-img-element -- `<img>` nativo, como la portada:
   esta página no carga el JS de next/image. */
// ============================================================
// KULTURA — Mini-landing de una cuña (F1, prueba de humo, D2)
//
// `/[locale]/series` y `/[locale]/anime`: una promesa, una portada real y un
// CTA de alta (fondo y tinta por contraste: `sceneColors`). Usa el lenguaje de la landing v2 (`landing.css`: ventana con
// chaflán, botón del color de la escena, pie con los legales), sin el motor
// WebGL ni la composición de la portada. HTML del servidor, cacheable en el
// CDN, más la isla mínima del CTA (`WedgeCta`).
// ============================================================

import type { LandingMedia } from "@/lib/landing/media";
import type { Wedge } from "@/lib/analytics/attribution";
import { WedgeCta } from "./WedgeCta";
import { LandingFooter, type LandingFooterCopy } from "./LandingFooter";
import { sceneColors } from "@/lib/landing/scene-color";
import "./landing.css";

export interface WedgeCopy {
  locale: "es" | "en";
  login: string;
  navLabel: string;
  title: string;
  lead: string;
  points: string[];
  cta: string;
  footer: LandingFooterCopy;
}

const pct = (n: number) => `${Math.round(n * 1000) / 10}%`;

export function WedgeLanding({
  wedge,
  poster,
  copy,
  base,
}: {
  wedge: Wedge;
  poster: LandingMedia;
  copy: WedgeCopy;
  base: string;
}) {
  const href = (p: string) => `${base}${p}`;
  const btn = sceneColors(poster.accent);
  return (
    <div
      className="kl kl-wedge"
      style={{ ["--scene" as string]: poster.accent, ["--scene-btn" as string]: btn.bg, ["--scene-ink" as string]: btn.ink }}
    >
      <header className="kl-top">
        <a className="kl-brand kl-display" href={href("")}>
          KULTURA
        </a>
        <nav aria-label={copy.navLabel}>
          {/* Con la cuña: si desde «Entrar» pasa a crear cuenta, el alta no la pierde. */}
          <a href={href(`/login?mode=login&wedge=${wedge}`)}>{copy.login}</a>
        </nav>
      </header>

      <main className="kl-main" id="main">
        <section className="kl-wedge-hero" aria-labelledby="kl-h1">
          <div className="kl-wedge-text">
            <h1 className="kl-display" id="kl-h1">
              {copy.title}
            </h1>
            <p className="kl-lead kl-sub">{copy.lead}</p>
            <ul className="kl-wedge-points">
              {copy.points.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
            <div className="kl-actions">
              <WedgeCta href={href(`/login?mode=register&wedge=${wedge}`)} wedge={wedge}>
                {copy.cta}
              </WedgeCta>
            </div>
          </div>
          <figure className="kl-win kl-wedge-win">
            <img
              className="kl-ph"
              src={poster.image}
              alt=""
              width={poster.width}
              height={poster.height}
              fetchPriority="high"
              decoding="async"
              style={{ objectPosition: `${pct(poster.focus[0])} ${pct(poster.focus[1])}` }}
            />
          </figure>
        </section>
      </main>

      <LandingFooter copy={copy.footer} base={base} />
    </div>
  );
}
