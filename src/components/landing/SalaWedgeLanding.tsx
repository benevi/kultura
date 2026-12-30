/* eslint-disable @next/next/no-img-element -- `<img>` nativo, como la portada:
   esta página no carga el JS de next/image. */
// ============================================================
// KULTURA — Mini-landing de cuña en «Sala» (fase 8.5, `SALA_MARCA=1`)
//
// La misma página que `WedgeLanding` (textos, enlaces, portada y pie) con la
// piel de la portada en «Sala» (`.kl.is-sala`): logo D1, esquinas rectas,
// Anybody en el titular y botón de «Sala» con el color de la escena (A5).
// HTML del servidor, cacheable, más la isla del CTA.
// ============================================================

import { SalaLogo } from "@/components/sala/SalaLogo";
import { CONTENIDO, TEXTO, salaButtonClasses } from "@/components/sala/sala-button-classes";
import { SalaChromeAssets } from "@/components/layout/sala/SalaChromeAssets";
import type { Wedge } from "@/lib/analytics/attribution";
import type { LandingMedia } from "@/lib/landing/media";
import { sceneColors } from "@/lib/landing/scene-color";
import { LandingFooter } from "./LandingFooter";
import { WedgeCta } from "./WedgeCta";
import type { WedgeCopy } from "./WedgeLanding";
import "./landing.css";

const pct = (n: number) => `${Math.round(n * 1000) / 10}%`;

function label(text: string) {
  return (
    <span className={CONTENIDO}>
      <span className={TEXTO}>{text}</span>
    </span>
  );
}

export function SalaWedgeLanding({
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
      className="kl is-sala kl-wedge"
      data-theme="dark"
      style={{ ["--scene" as string]: poster.accent, ["--scene-btn" as string]: btn.bg, ["--scene-ink" as string]: btn.ink }}
    >
      <header className="kl-top-sala font-sala-text" data-sala-header="">
        <SalaChromeAssets />
        <a href={href("")} className="flex shrink-0 items-center min-h-sala-target text-sala-ink sala-focused:sala-focus">
          <SalaLogo height={24} />
        </a>
        <nav aria-label={copy.navLabel}>
          {/* Con la cuña: si desde «Entrar» pasa a crear cuenta, el alta no la pierde. */}
          <a href={href(`/login?mode=login&wedge=${wedge}`)} className={salaButtonClasses("quiet", "px-4")}>
            {label(copy.login)}
          </a>
        </nav>
      </header>

      <main className="kl-main" id="main">
        <section className="kl-wedge-hero" aria-labelledby="kl-h1">
          <div className="kl-wedge-text">
            <h1 className="sala-type-title [font-stretch:88%] text-balance [overflow-wrap:anywhere]" id="kl-h1">
              {copy.title}
            </h1>
            <p className="kl-lead kl-sub">{copy.lead}</p>
            <ul className="kl-wedge-points">
              {copy.points.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
            <div className="kl-actions">
              <WedgeCta
                href={href(`/login?mode=register&wedge=${wedge}`)}
                wedge={wedge}
                className={salaButtonClasses("primary", "kl-scene-btn")}
              >
                {label(copy.cta)}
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

      <LandingFooter copy={copy.footer} base={base} sala />
    </div>
  );
}
