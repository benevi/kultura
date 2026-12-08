"use client";

// ============================================================
// KULTURA — Entrar, crear cuenta y recuperar la contraseña en «Sala»
// (fase 8.5 En1, bandera SALA_ENTRADA).
//
// La misma lógica que `LoginPage` (`useAuthFlow`): solo cambia la piel. Va
// dentro de `SalaAuthShell`, que pone el fondo, el logo y el pie. Lo que se
// decidió para la pantalla de hoy se mantiene: título visible por modo (Q5),
// sin personaje (Q12), Google con su nota antes de pulsar (En0a, MOV-11), la
// casilla y la primera capa del art. 13 antes de crear la cuenta (SEG-7, A23),
// el foco que no se pierde al cargar (A16) y «Ya puedes reenviar» una sola
// vez (A39).
// ============================================================

import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { useAuthFlow } from "@/hooks/useAuthFlow";
import { SalaButton } from "@/components/sala/SalaButton";
import { SalaCheckbox } from "@/components/sala/SalaCheckbox";
import { SalaInput } from "@/components/sala/SalaInput";
import { SalaNotice } from "@/components/sala/SalaNotice";
import { DESHABILITADO } from "@/components/sala/sala-button-classes";
import { CLASES, TEXTO_SUELTO } from "@/components/sala/sala-link-classes";
import { cn } from "@/lib/utils/index";
import { GoogleIcon } from "@/components/auth/GoogleIcon";

/**
 * Un botón que no se puede usar ahora pero conserva el foco (`aria-disabled`,
 * A16): el aspecto del deshabilitado de «Sala» también al pasar el puntero y
 * al pulsar, que `SalaButton` solo quita con `disabled`.
 */
const EN_ESPERA = cn(
  DESHABILITADO,
  "sala-hover:border-sala-border sala-hover:bg-transparent sala-hover:text-sala-ink-disabled",
  "sala-pressed:border-sala-border sala-pressed:bg-transparent sala-pressed:text-sala-ink-disabled",
  "[&>span:first-child]:sala-pressed:scale-100"
);

/** Enlace suelto de «Sala» (el texto va en su `<span>`, que es lo que se marca). */
function SueltoLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link href={href} className={CLASES.standalone}>
      <span className={TEXTO_SUELTO}>{children}</span>
    </Link>
  );
}

export function SalaLoginPage({ locale }: { locale: string }) {
  const tAuth = useTranslations("auth");
  const {
    mode,
    accountNotice,
    form,
    setField,
    sent,
    cooldown,
    resending,
    resent,
    hydrated,
    inApp,
    intentHref,
    copied,
    emailRef,
    passwordRef,
    termsRef,
    sentHeadingRef,
    termsAccepted,
    changeTerms,
    handleSubmit,
    handleGoogleLogin,
    handleResend,
    copyLink,
    modeHref,
    backToForm,
  } = useAuthFlow(locale, { keepEmail: true });
  const googleBlocked = form.loading || inApp !== null;
  const inAppNoteRef = useRef<HTMLDivElement>(null);

  // Al cambiar de modo (no al cargar), el foco va al título: el enlace pulsado
  // («¿Olvidaste tu contraseña?») desaparece y el título de la página no
  // cambia, así que sin esto el foco caía a `body` sin anunciar nada (2.4.3).
  const headingRef = useRef<HTMLHeadingElement>(null);
  const shownMode = useRef(mode);
  useEffect(() => {
    if (shownMode.current === mode) return;
    shownMode.current = mode;
    headingRef.current?.focus();
  }, [mode]);

  // A39: como en `LoginPage`.
  const [resendReady, setResendReady] = useState(false);
  const prevCooldown = useRef(cooldown);
  useEffect(() => {
    if (prevCooldown.current > 0 && cooldown === 0) setResendReady(true);
    else if (cooldown > 0) setResendReady(false);
    prevCooldown.current = cooldown;
  }, [cooldown]);

  // A39: quien no ve la pantalla sabe que el enlace abre otra pestaña.
  const newTab = <span className="sr-only"> {tAuth("newTab")}</span>;
  const otraPestana = (href: "/terms" | "/privacy") =>
    function EnlaceOtraPestana(chunks: React.ReactNode) {
      return (
        <Link href={href} target="_blank" rel="noopener" className={CLASES.inline}>
          {chunks}
          {newTab}
        </Link>
      );
    };

  // -------------------------------------------------------------------------
  // «Revisa tu correo»
  // -------------------------------------------------------------------------

  if (sent) {
    return (
      <div data-sala-login="sent">
        <h1 ref={sentHeadingRef} tabIndex={-1} className="sala-type-heading outline-none [overflow-wrap:anywhere]">
          {tAuth("checkEmail")}
        </h1>
        <div role="status" className="mt-4 flex flex-col gap-3">
          <p className="sala-type-text">
            {tAuth.rich(sent === "reset" ? "resetSentBody" : "checkEmailBody", {
              email: form.email,
              strong: (chunks) => <strong className="break-all font-semibold">{chunks}</strong>,
            })}
          </p>
          <p className="sala-type-small text-sala-ink-secondary">{tAuth("checkSpam")}</p>
          {resent ? <p className="sala-type-text font-semibold">{tAuth("resent")}</p> : null}
        </div>
        <p data-resend-ready role="status" className="sr-only">
          {resendReady && !resending ? tAuth("resendReady") : ""}
        </p>

        {form.error ? (
          <SalaNotice tone="error" className="mt-6">
            {form.error}
          </SalaNotice>
        ) : null}

        <SalaButton
          variant="secondary"
          className={cn("mt-6 w-full", cooldown > 0 && EN_ESPERA)}
          // A16: tras reenviar empieza otra cuenta atrás; con `disabled` el
          // foco del botón recién pulsado caería a `body`.
          onClick={cooldown > 0 ? undefined : () => handleResend(sent)}
          aria-disabled={cooldown > 0 || resending || undefined}
          loading={resending}
          loadingLabel={tAuth("loading")}
        >
          {/* El nombre no cambia cada segundo: los segundos solo se ven. */}
          {tAuth("resend")}
          {cooldown > 0 ? <span aria-hidden="true"> · {cooldown} s</span> : null}
        </SalaButton>

        <div className="mt-2">
          <button type="button" onClick={backToForm} className={CLASES.standalone}>
            <span className={TEXTO_SUELTO}>{tAuth("useAnotherEmail")}</span>
          </button>
        </div>
      </div>
    );
  }

  // -------------------------------------------------------------------------
  // Formulario
  // -------------------------------------------------------------------------

  const heading =
    mode === "login" ? tAuth("loginTitle") : mode === "register" ? tAuth("registerTitle") : tAuth("resetTitle");

  return (
    <div data-sala-login={mode}>
      <h1 ref={headingRef} tabIndex={-1} className="sala-type-heading outline-none [overflow-wrap:anywhere]">
        {heading}
      </h1>
      <p className="mt-3 sala-type-text text-sala-ink-secondary">
        {mode === "reset" ? tAuth("resetIntro") : tAuth("valueLine")}
      </p>

      {accountNotice ? <SalaNotice className="mt-6">{accountNotice}</SalaNotice> : null}

      {/* MOV-11: Google no deja entrar desde el navegador de las apps sociales. */}
      {mode !== "reset" && inApp ? (
        <div
          id="inapp-note"
          ref={inAppNoteRef}
          tabIndex={-1}
          role="note"
          aria-labelledby="inapp-title"
          className="mt-6 outline-none sala-focused:sala-focus"
        >
          <SalaNotice
            live="off"
            title={<span id="inapp-title">{tAuth("inAppTitle")}</span>}
            action={
              <>
                {inApp.android && intentHref ? (
                  <a href={intentHref} className={CLASES.standalone}>
                    <span className={TEXTO_SUELTO}>{tAuth("inAppOpenChrome")}</span>
                  </a>
                ) : null}
                <button type="button" onClick={copyLink} className={CLASES.standalone}>
                  <span aria-live="polite" className={TEXTO_SUELTO}>
                    {copied ? tAuth("inAppCopied") : tAuth("inAppCopy")}
                  </span>
                </button>
              </>
            }
          >
            {tAuth("inAppBody")}
          </SalaNotice>
        </div>
      ) : null}

      {mode !== "reset" ? (
        <div className="mt-8">
          {/* A16 y A38: `aria-disabled` y no `disabled` mientras carga o en un
              navegador integrado: no pierde el foco, y pulsarlo ahí lleva al
              aviso con las salidas. Antes de hidratar, `disabled` de verdad. */}
          <SalaButton
            variant="secondary"
            icon={<GoogleIcon />}
            className={cn("w-full", hydrated && googleBlocked && EN_ESPERA)}
            disabled={!hydrated}
            onClick={inApp ? () => inAppNoteRef.current?.focus() : googleBlocked ? undefined : handleGoogleLogin}
            aria-disabled={(hydrated && googleBlocked) || undefined}
            aria-describedby="google-note"
          >
            {tAuth("continueWithGoogle")}
          </SalaButton>
          <p id="google-note" className="mt-2 sala-type-small text-sala-ink-secondary">
            {inApp ? tAuth("inAppGoogleNote") : tAuth("googleCreatesAccount")}
          </p>

          <div className="my-6 flex items-center gap-3" aria-hidden="true">
            <div className="h-0.5 flex-1 bg-sala-border" />
            <span className="sala-type-small text-sala-ink-secondary">{tAuth("or")}</span>
            <div className="h-0.5 flex-1 bg-sala-border" />
          </div>
        </div>
      ) : null}

      {/* `method="post"`: si algo lo enviase sin JS, los datos no irían en la URL. */}
      <form onSubmit={handleSubmit} noValidate method="post" className={cn("flex flex-col gap-6", mode === "reset" && "mt-8")}>
        <SalaInput
          ref={emailRef}
          id="email"
          name="email"
          type="email"
          inputMode="email"
          autoComplete="email"
          label={tAuth("email")}
          value={form.email}
          onChange={(e) => setField("email", e.target.value)}
          error={form.fieldErrors.email}
          required
        />

        {mode !== "reset" ? (
          <SalaInput
            ref={passwordRef}
            id="password"
            name="password"
            type="password"
            autoComplete={mode === "register" ? "new-password" : "current-password"}
            label={tAuth("password")}
            hint={mode === "register" ? tAuth("passwordHint") : undefined}
            revealLabel={tAuth("showPasswordLabel")}
            value={form.password}
            onChange={(e) => setField("password", e.target.value)}
            error={form.fieldErrors.password}
            required
          />
        ) : null}

        {mode === "register" ? (
          <>
            <SalaCheckbox
              ref={termsRef}
              id="terms"
              name="terms"
              checked={termsAccepted}
              onChange={(e) => changeTerms(e.target.checked)}
              error={form.fieldErrors.terms}
              required
              label={tAuth.rich("termsLabel", { terms: otraPestana("/terms"), privacy: otraPestana("/privacy") })}
            />
            {/* A23: primera capa del art. 13, antes del botón que crea la cuenta. */}
            <p data-first-layer className="sala-type-small text-sala-ink-secondary">
              {tAuth.rich("privacyFirstLayer", { privacy: otraPestana("/privacy") })}
            </p>
          </>
        ) : null}

        {/* Error global: se anuncia (A7) y el foco se queda en el botón (A16). */}
        {form.error ? (
          <SalaNotice
            tone="error"
            action={
              form.errorKey === "emailNotConfirmed" ? (
                <SalaButton
                  variant="quiet"
                  className={cn("-mx-3", resending && EN_ESPERA)}
                  onClick={resending ? undefined : () => handleResend("signup")}
                  aria-disabled={resending || undefined}
                >
                  {tAuth("resendConfirmation")}
                </SalaButton>
              ) : form.errorKey === "userAlreadyExists" && mode === "register" ? (
                // Q9: las dos salidas, sin decir cuál es la buena.
                <>
                  <SueltoLink href={modeHref("login")}>{tAuth("signIn")}</SueltoLink>
                  <SueltoLink href={modeHref("reset")}>{tAuth("recoverPassword")}</SueltoLink>
                </>
              ) : undefined
            }
          >
            {form.error}
          </SalaNotice>
        ) : null}

        <SalaButton
          type="submit"
          className="w-full"
          loading={form.loading}
          loadingLabel={tAuth("loading")}
          disabled={!hydrated}
        >
          {mode === "login" ? tAuth("signIn") : mode === "register" ? tAuth("createAccount") : tAuth("sendResetLink")}
        </SalaButton>
      </form>

      {mode === "login" ? (
        <div className="mt-4">
          <SueltoLink href={modeHref("reset")}>{tAuth("forgotPassword")}</SueltoLink>
        </div>
      ) : null}

      {/* Cambio de modo como enlace de verdad (ROJO-10): funciona antes de hidratar. */}
      <p className="mt-4 flex flex-wrap items-center gap-x-2 sala-type-text text-sala-ink-secondary">
        {mode === "reset" ? (
          <>
            <span>{tAuth("rememberedIt")}</span>
            <SueltoLink href={modeHref("login")}>{tAuth("signIn")}</SueltoLink>
          </>
        ) : (
          <>
            <span>{mode === "login" ? tAuth("dontHaveAccount") : tAuth("alreadyHaveAccount")}</span>
            <SueltoLink href={modeHref(mode === "login" ? "register" : "login")}>
              {mode === "login" ? tAuth("signUpAction") : tAuth("signIn")}
            </SueltoLink>
          </>
        )}
      </p>
    </div>
  );
}
