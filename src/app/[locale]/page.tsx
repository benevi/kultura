import { getTranslations, setRequestLocale } from "next-intl/server";
import { routing } from "@/i18n/routing";
import { kulturaDisplay } from "@/app/fonts";
import { Landing, COMPARE_FORMATS, type LandingCopy } from "@/components/landing/Landing";
import { renderDataAttribution } from "@/components/legal/DataAttribution";
import { legalFooterLinks } from "@/lib/legal/footer-links";
import { getLandingMedia } from "@/lib/landing/media";
import { buildLandingScenes } from "@/lib/landing/scenes";
import { localizeScenes } from "@/lib/landing/titles";
import { faqJsonLd, faqKeys, type FaqItem } from "@/lib/landing/faq";
import { env } from "@/lib/env.server";
import { salaEntradaForAll } from "@/lib/flags/sala";
import { siteUrl } from "@/lib/site-url";
import type { Metadata } from "next";

interface Props {
  params: Promise<{ locale: string }>;
}

// D-02: la portada sale del CDN. Se pinta en el build (un HTML por idioma) y
// se regenera cada día, como la muestra de portadas que enseña.
export const revalidate = 86400;

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const l = locale === "en" ? "en" : "es";
  setRequestLocale(l);
  const t = await getTranslations({ locale: l, namespace: "landing" });
  // D-11: la misma promesa que el h1 en <title>, OG y la tarjeta de X.
  const title = t("seo.title");
  const description = t("seo.description");
  const base = siteUrl();
  const url = `${base}/${l}`;
  return {
    title: { absolute: title },
    description,
    alternates: {
      canonical: url,
      // A40 (En0i): `/` elige el idioma (cabecera Accept-Language o cookie):
      // es la URL para quien no encaja en ninguno. Solo la portada: el resto
      // de páginas no tiene versión sin idioma y su x-default es la de /es.
      languages: { es: `${base}/es`, en: `${base}/en`, "x-default": `${base}/` },
    },
    // Objeto completo: el de la página SUSTITUYE al del layout (no se mezcla),
    // así que `siteName` y `type` tienen que repetirse aquí. La imagen la pone
    // `opengraph-image.tsx` (y Next la copia a `twitter:image`).
    openGraph: {
      title,
      description,
      url,
      siteName: "KULTURA",
      type: "website",
      locale: l === "en" ? "en_US" : "es_ES",
      alternateLocale: l === "en" ? ["es_ES"] : ["en_US"],
    },
    twitter: { card: "summary_large_image", title, description },
  };
}

export default async function HomePage({ params }: Props) {
  const locale = (await params).locale === "en" ? "en" : "es";
  setRequestLocale(locale);
  const [t, ts, tm, tl, tn, tc, media] = await Promise.all([
    getTranslations({ locale, namespace: "landing" }),
    getTranslations({ locale, namespace: "status" }),
    getTranslations({ locale, namespace: "media" }),
    getTranslations({ locale, namespace: "legal" }),
    getTranslations({ locale, namespace: "nav" }),
    getTranslations({ locale, namespace: "calendar" }),
    getLandingMedia(),
  ]);
  // Imágenes de la semana; el hueco que falte usa el respaldo fijo.
  const scenes = await localizeScenes(buildLandingScenes(media), locale);
  // E-DEMO: el botón solo existe si la cuenta demo está configurada.
  const demo = env.DEMO_USER_EMAIL ? t("hero.demo") : undefined;
  // En5a: la portada en «Sala» solo con SALA_ENTRADA=1 (sigue estática, [Q3]).
  const sala = salaEntradaForAll();

  const faq: FaqItem[] = faqKeys(Boolean(demo), sala).map((key) => ({
    key,
    q: t(`faq.${key}.q`),
    a: t(`faq.${key}.a`),
  }));

  const other = locale === "es" ? "en" : "es";
  const copy: LandingCopy = {
    locale,
    nav: {
      label: t("nav.label"),
      features: t("nav.features"),
      faq: t("faq.title"),
      login: t("nav.login"),
    },
    hero: {
      lead: t("hero.lead"),
      cta: t("hero.cta"),
      demo,
      scenes: t("hero.scenes"),
      pause: t("hero.pause"),
      play: t("hero.play"),
    },
    features: {
      // En6d: con «Sala», «Más que una lista» y la frase de IA que deja claro que se pide.
      title: sala ? t("features.titleSala") : t("features.title"),
      items: [
        // En6d: con «Sala» sale «Biblioteca personal» (repite «Un día cualquiera»)
        // y entra «Calendario», con el nombre y la frase de la propia página.
        sala ? { title: tc("title"), desc: tc("intro") } : { title: t("features.library"), desc: t("features.libraryDesc") },
        ...(["ai", "friends", "lists"] as const).map((k) => ({
          title: t(`features.${k}`),
          desc: sala && k === "ai" ? t("features.aiDescSala") : t(`features.${k}Desc`),
        })),
      ],
      hold: t("features.hold"),
      holdLabel: t("features.holdLabel"),
      friendNow: t.raw("features.friendNow") as string,
    },
    how: {
      title: t("how.title"),
      steps: (["find", "track", "share"] as const).map((k) => ({
        title: t(`how.steps.${k}.title`),
        desc: t(`how.steps.${k}.desc`),
      })),
      status: ts("completed"),
    },
    day: {
      title: t("day.title"),
      // En el orden de `DAY_FORMATS` (serie, manga, juego y libro).
      lines: [t("day.lines.series"), t("day.lines.manga"), t("day.lines.game"), t("day.lines.book")],
    },
    closing: { lead: t("closing.lead") },
    compare: {
      title: t("compare.title"),
      sub: t("compare.sub"),
      app: t("compare.appHeader"),
      yes: t("compare.yes"),
      no: t("compare.no"),
      note: t("compare.note"),
      formats: Object.fromEntries(COMPARE_FORMATS.map((f) => [f, t(`formats.${f}`)])) as LandingCopy["compare"]["formats"],
      short: Object.fromEntries(COMPARE_FORMATS.map((f) => [f, t(`formatsShort.${f}`)])) as LandingCopy["compare"]["short"],
    },
    faq: { title: t("faq.title"), items: faq },
    footer: {
      nav: tn("footerNav"),
      links: legalFooterLinks(tl),
      otherLocale: { href: `/${other}`, text: t("footer.otherLocale"), lang: other },
    },
    attribution: await (sala ? renderDataAttribution("", { sala: true }) : renderDataAttribution()),
    typeLabel: Object.fromEntries(COMPARE_FORMATS.map((f) => [f, tm(f)])),
  };

  const base = siteUrl();
  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebApplication",
        name: "KULTURA",
        url: `${base}/${locale}`,
        description: t("seo.description"),
        applicationCategory: "EntertainmentApplication",
        operatingSystem: "Web",
        inLanguage: locale,
        // En6a: sin `offers` (precio 0): la portada ya no promete «gratis».
      },
      faqJsonLd(faq),
    ],
  };

  return (
    // En5b: con «Sala» la portada no usa `kulturaDisplay` (la palabra es un trazado).
    <div className={sala ? undefined : kulturaDisplay.variable}>
      <Landing scenes={scenes} copy={copy} base={`/${locale}`} sala={sala} />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }}
      />
    </div>
  );
}
