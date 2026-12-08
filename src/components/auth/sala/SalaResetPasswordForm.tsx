"use client";

// ============================================================
// KULTURA — «Elige una contraseña nueva» en «Sala» (fase 8.5 En2, bandera
// SALA_ENTRADA).
//
// La misma lógica que `ResetPasswordForm` (`useResetPassword`): solo cambia la
// piel. Va dentro de `SalaAuthShell`. Los finales (enlace que no sirve, cuenta
// demo, contraseña cambiada) son un `SalaBlockState` con el título como `h1`
// y su propia `key`: se monta de nuevo en cada final, el foco va al título y
// lee la explicación (A39).
// ============================================================

import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { useResetPassword } from "@/hooks/useResetPassword";
import { SalaBlockState } from "@/components/sala/SalaBlockState";
import { SalaButton } from "@/components/sala/SalaButton";
import { SalaCheckbox } from "@/components/sala/SalaCheckbox";
import { SalaInput } from "@/components/sala/SalaInput";
import { SalaNotice } from "@/components/sala/SalaNotice";
import { DESHABILITADO } from "@/components/sala/sala-button-classes";
import { CLASES, TEXTO_SUELTO } from "@/components/sala/sala-link-classes";
import { cn } from "@/lib/utils/index";

/** Como en `SalaLoginPage`: el aspecto deshabilitado sin perder el foco (A16). */
const EN_ESPERA = cn(
  DESHABILITADO,
  "sala-hover:border-sala-border sala-hover:bg-transparent sala-hover:text-sala-ink-disabled",
  "sala-pressed:border-sala-border sala-pressed:bg-transparent sala-pressed:text-sala-ink-disabled",
  "[&>span:first-child]:sala-pressed:scale-100"
);

export function SalaResetPasswordForm({ locale }: { locale: string }) {
  const tAuth = useTranslations("auth");
  const {
    status,
    password,
    setPassword,
    repeat,
    setRepeat,
    signOutOthers,
    setSignOutOthers,
    needsCode,
    code,
    setCode,
    codeResent,
    sendingCode,
    fieldErrors,
    error,
    saving,
    email,
    passwordRef,
    repeatRef,
    codeRef,
    doneText,
    handleSubmit,
    resendCode,
    finish,
  } = useResetPassword(locale);

  if (status === "invalid") {
    return (
      <SalaBlockState
        key="invalid"
        data-sala-reset="invalid"
        headingLevel={1}
        focusTitle
        className="py-0"
        title={tAuth("resetLinkInvalidTitle")}
        description={tAuth("resetLinkInvalid")}
        action={
          <SalaButton asChild>
            <Link href="/login?mode=reset">{tAuth("requestNewLink")}</Link>
          </SalaButton>
        }
      />
    );
  }

  if (status === "demo") {
    return (
      <SalaBlockState
        key="demo"
        data-sala-reset="demo"
        headingLevel={1}
        focusTitle
        className="py-0"
        title={tAuth("demoNoPasswordTitle")}
        description={tAuth("demoNoPassword")}
        action={
          <SalaButton asChild>
            <Link href="/login?mode=register">{tAuth("createAccount")}</Link>
          </SalaButton>
        }
      />
    );
  }

  if (status === "done") {
    return (
      <SalaBlockState
        key="done"
        data-sala-reset="done"
        headingLevel={1}
        focusTitle
        className="py-0"
        title={tAuth("passwordChangedTitle")}
        description={doneText}
        action={<SalaButton onClick={finish}>{tAuth("continue")}</SalaButton>}
      />
    );
  }

  return (
    <div data-sala-reset={status}>
      <h1 className="sala-type-heading [overflow-wrap:anywhere]">{tAuth("newPasswordTitle")}</h1>
      {/* «Comprobando el enlace…» llega ya con la página; la región sigue
          montada para que el formulario la sustituya sin dejar un aviso nacido
          con texto. */}
      <p role="status" className={status === "checking" ? "mt-4 sala-type-text text-sala-ink-secondary" : "sr-only"}>
        {status === "checking" ? tAuth("checkingLink") : ""}
      </p>

      {status === "ready" ? (
        <form onSubmit={handleSubmit} noValidate method="post" className="mt-6 flex flex-col gap-6">
          {/* Para que el gestor de contraseñas sepa a qué cuenta guardar la
              nueva: campo de usuario invisible con el correo de la sesión. */}
          <input
            type="text"
            name="username"
            autoComplete="username"
            value={email}
            readOnly
            tabIndex={-1}
            aria-hidden="true"
            className="sr-only"
          />
          <SalaInput
            ref={passwordRef}
            id="new-password"
            name="new-password"
            type="password"
            autoComplete="new-password"
            label={tAuth("newPassword")}
            hint={tAuth("passwordHint")}
            revealLabel={tAuth("showPasswordLabel")}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            error={fieldErrors.password}
            required
          />
          <SalaInput
            ref={repeatRef}
            id="repeat-password"
            name="repeat-password"
            type="password"
            autoComplete="new-password"
            label={tAuth("repeatPassword")}
            revealLabel={tAuth("showPasswordLabel")}
            value={repeat}
            onChange={(e) => setRepeat(e.target.value)}
            error={fieldErrors.repeat}
            required
          />

          {/* A8: la persona decide; marcada de entrada, que es lo prudente. */}
          <SalaCheckbox
            id="sign-out-others"
            name="sign-out-others"
            checked={signOutOthers}
            onChange={(e) => setSignOutOthers(e.target.checked)}
            label={tAuth("signOutOthers")}
            hint={tAuth("signOutOthersHint")}
          />

          {/* Q10: solo si Supabase pide confirmar que es la persona. */}
          {needsCode ? (
            <div className="flex flex-col gap-3">
              {/* La explicación va como ayuda del campo: el lector dice antes
                  el error que la frase larga (3.3.1). */}
              <SalaInput
                ref={codeRef}
                id="reauth-code"
                name="one-time-code"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={10}
                label={tAuth("reauthCode")}
                hint={tAuth.rich("reauthIntro", {
                  email,
                  strong: (chunks) => <strong className="break-all font-semibold">{chunks}</strong>,
                })}
                value={code}
                onChange={(e) => setCode(e.target.value)}
                error={fieldErrors.code}
                required
              />
              <div>
                <button
                  type="button"
                  onClick={resendCode}
                  aria-disabled={sendingCode || saving || undefined}
                  className={cn(CLASES.standalone, "aria-disabled:cursor-wait aria-disabled:text-sala-ink-disabled")}
                >
                  <span className={TEXTO_SUELTO}>{tAuth("reauthResend")}</span>
                </button>
                <p role="status" className="sala-type-small text-sala-ink-secondary">
                  {codeResent ? tAuth("reauthResent") : ""}
                </p>
              </div>
            </div>
          ) : null}

          {error ? <SalaNotice tone="error">{error}</SalaNotice> : null}

          <SalaButton
            type="submit"
            className={cn("w-full", sendingCode && EN_ESPERA)}
            // Mientras se pide otro código no se guarda (Q10). `aria-disabled`
            // va aquí entero: el de la carga se sustituiría.
            aria-disabled={saving || sendingCode || undefined}
            loading={saving}
            loadingLabel={tAuth("saving")}
          >
            {tAuth("savePassword")}
          </SalaButton>
        </form>
      ) : null}
    </div>
  );
}
