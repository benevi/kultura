import { SalaLogo } from "@/components/sala/SalaLogo";
import { CONTENIDO, TEXTO, salaButtonClasses } from "@/components/sala/sala-button-classes";
import { SalaChromeAssets } from "@/components/layout/sala/SalaChromeAssets";

/**
 * Cabecera de la portada en «Sala» (fase 8.5 En5a, `SALA_ENTRADA=1`): la
 * pública de «Sala» (`SalaPublicHeader`) sin su franja, encima de la imagen.
 *
 * - Enlaces `<a>` del servidor (REN-9): la portada no carga el JS de la
 *   cabecera con sesión. Las clases salen de `sala-button-classes` (0 KB).
 * - «Entrar» y «Crear cuenta» siempre («Crear cuenta» en secundario: el
 *   relleno es del botón del hero, con el color de la escena; En5b); «Qué hay dentro» y «Preguntas», desde
 *   861 px, como hoy.
 * - Sobre la imagen, un velo del fondo de «Sala» (`.kl-top-sala`) que es
 *   opaco donde va el texto: la tinta no depende de la portada de la semana.
 * - Cabe en 320 px: por debajo de 400 px va solo el símbolo.
 */
export function LandingSalaHeader({
  home,
  copy,
  signUp,
}: {
  home: string;
  copy: { label: string; features: string; faq: string; login: string };
  signUp: string;
}) {
  const compact = "px-3 sm:px-6";
  const label = (text: string) => (
    <span className={CONTENIDO}>
      <span className={TEXTO}>{text}</span>
    </span>
  );
  return (
    <header className="kl-top-sala font-sala-text" data-sala-header="">
      <SalaChromeAssets />
      <a href={home} className="flex shrink-0 items-center min-h-sala-target text-sala-ink sala-focused:sala-focus">
        <SalaLogo height={24} variant="symbol" className="h-6 w-auto min-[400px]:hidden" />
        <SalaLogo height={24} className="hidden h-6 w-auto min-[400px]:block" />
      </a>
      <nav aria-label={copy.label} className="flex items-center gap-1 sm:gap-2">
        <a href="#dentro" className={salaButtonClasses("quiet", "px-4 max-[860px]:hidden")}>
          {label(copy.features)}
        </a>
        <a href="#preguntas" className={salaButtonClasses("quiet", "px-4 max-[860px]:hidden")}>
          {label(copy.faq)}
        </a>
        <a href={`${home}/login?mode=login`} className={salaButtonClasses("quiet", compact)}>
          {label(copy.login)}
        </a>
        {/* En5b: secundario (contorno) para no competir con el relleno del hero. */}
        <a href={`${home}/login?mode=register`} className={salaButtonClasses("secondary", compact)}>
          {label(signUp)}
        </a>
      </nav>
    </header>
  );
}
