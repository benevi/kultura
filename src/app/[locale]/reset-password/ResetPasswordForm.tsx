"use client";

import { useEffect, useRef } from "react";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { KButton } from "@/components/ui/KButton";
import { KInput } from "@/components/ui/KInput";
import { Logo } from "@/components/layout/Logo";
import { useResetPassword } from "@/hooks/useResetPassword";
import { AuthShell } from "../login/AuthShell";
import { PasswordField } from "../login/PasswordField";
import { AuthError } from "../login/AuthError";

interface ResetPasswordFormProps {
  locale: string;
}

/**
 * Pantalla "Elige una contraseña nueva" (R1). La lógica (sesión, Q10, A8)
 * vive en `useResetPassword` (En2), que comparte con la de «Sala».
 */
export function ResetPasswordForm({ locale }: ResetPasswordFormProps) {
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
  const doneRef = useRef<HTMLParagraphElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);

  // A39: el enlace caducado (o la cuenta demo) no es una alarma: se dice en la
  // región de estado y el foco va al título, que es donde empieza lo que hay
  // que leer. Antes, `role="alert"` nacido con el texto y el foco en `body`.
  useEffect(() => {
    if (status === "done") doneRef.current?.focus();
    else if (status === "invalid" || status === "demo") headingRef.current?.focus();
  }, [status]);

  const statusText =
    status === "checking"
      ? tAuth("checkingLink")
      : status === "invalid"
        ? tAuth("resetLinkInvalid")
        : status === "demo"
          ? tAuth("demoNoPassword")
          : "";

  return (
    <AuthShell backLabel={tAuth("backHome")}>
      <div className="flex justify-center">
        <Logo size={32} />
      </div>
      <h1
        ref={headingRef}
        tabIndex={-1}
        className="mt-7 text-center font-display text-xl font-extrabold text-text-primary outline-none"
      >
        {/* El foco llega aquí con el enlace caducado: el título no promete
            lo que no se puede hacer. */}
        {status === "invalid" ? tAuth("resetLinkInvalidTitle") : tAuth("newPasswordTitle")}
      </h1>

      {/* Una sola región de estado, montada desde el principio: el cambio de
          «Comprobando el enlace…» al resultado se anuncia (un aviso que nace
          con su texto, no siempre). */}
      <p
        role="status"
        className={
          statusText
            ? `mt-6 text-center font-body text-sm ${status === "checking" ? "text-text-tertiary" : "text-text-secondary"}`
            : "sr-only"
        }
      >
        {statusText}
      </p>

      {status === "invalid" && (
        <KButton size="lg" className="mt-5 w-full" asChild>
          <Link href="/login?mode=reset">{tAuth("requestNewLink")}</Link>
        </KButton>
      )}

      {status === "demo" && (
        <KButton size="lg" className="mt-5 w-full" asChild>
          <Link href="/login?mode=register">{tAuth("createAccount")}</Link>
        </KButton>
      )}

      {status === "done" && (
        <div className="mt-6 flex flex-col gap-5 text-center">
          <p
            ref={doneRef}
            tabIndex={-1}
            role="status"
            className="font-body text-sm text-text-secondary outline-none"
          >
            {doneText}
          </p>
          <KButton size="lg" className="w-full" onClick={finish}>
            {tAuth("continue")}
          </KButton>
        </div>
      )}

      {status === "ready" && (
        <form onSubmit={handleSubmit} noValidate method="post" className="mt-6 flex flex-col gap-[18px]">
          {/* Para que el gestor de contraseñas sepa a qué cuenta guardar la
              nueva: campo de usuario invisible con el email de la sesión. */}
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
          <PasswordField
            ref={passwordRef}
            id="new-password"
            name="new-password"
            autoComplete="new-password"
            label={tAuth("newPassword")}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            error={fieldErrors.password}
            hint={tAuth("passwordHint")}
            aria-required="true"
            aria-invalid={fieldErrors.password ? true : undefined}
            showText={tAuth("showPassword")}
            hideText={tAuth("hidePassword")}
            showLabel={tAuth("showPasswordLabel")}
            hideLabel={tAuth("hidePasswordLabel")}
          />
          <PasswordField
            ref={repeatRef}
            id="repeat-password"
            name="repeat-password"
            autoComplete="new-password"
            label={tAuth("repeatPassword")}
            value={repeat}
            onChange={(e) => setRepeat(e.target.value)}
            error={fieldErrors.repeat}
            aria-required="true"
            aria-invalid={fieldErrors.repeat ? true : undefined}
            showText={tAuth("showPassword")}
            hideText={tAuth("hidePassword")}
            showLabel={tAuth("showPasswordLabel")}
            hideLabel={tAuth("hidePasswordLabel")}
          />

          {/* A8: la persona decide; marcada de entrada, que es lo prudente
              cuando se recupera una contraseña. */}
          <div className="flex flex-col gap-1">
            <label
              htmlFor="sign-out-others"
              className="flex min-h-[44px] cursor-pointer items-start gap-3 rounded-2xl bg-surface-elevated px-[18px] py-3"
            >
              <input
                id="sign-out-others"
                name="sign-out-others"
                type="checkbox"
                checked={signOutOthers}
                onChange={(e) => setSignOutOthers(e.target.checked)}
                aria-labelledby="sign-out-others-label"
                aria-describedby="sign-out-others-hint"
                className="mt-0.5 h-5 w-5 flex-shrink-0 cursor-pointer accent-accent-pink"
              />
              <span className="flex flex-col gap-0.5">
                <span id="sign-out-others-label" className="font-body text-sm font-bold leading-5 text-text-primary">
                  {tAuth("signOutOthers")}
                </span>
                <span id="sign-out-others-hint" className="font-body text-meta leading-5 text-text-secondary">
                  {tAuth("signOutOthersHint")}
                </span>
              </span>
            </label>
          </div>

          {/* Q10: solo si Supabase pide confirmar que es la persona. */}
          {needsCode && (
            <div className="flex flex-col gap-3">
              <p id="reauth-intro" className="font-body text-sm text-text-secondary">
                {tAuth.rich("reauthIntro", {
                  email,
                  strong: (chunks) => (
                    <strong className="break-all font-bold text-text-primary">{chunks}</strong>
                  ),
                })}
              </p>
              <KInput
                ref={codeRef}
                id="reauth-code"
                name="one-time-code"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={10}
                label={tAuth("reauthCode")}
                value={code}
                onChange={(e) => setCode(e.target.value)}
                error={fieldErrors.code}
                aria-required="true"
                aria-invalid={fieldErrors.code ? true : undefined}
                aria-describedby="reauth-intro"
              />
              <div className="flex flex-col items-start gap-1">
                <button
                  type="button"
                  onClick={resendCode}
                  aria-disabled={sendingCode || saving || undefined}
                  className="inline-block py-2 font-body text-sm font-bold text-text-primary underline underline-offset-4 aria-disabled:cursor-wait aria-disabled:opacity-40 forced-colors:aria-disabled:[color:GrayText]"
                >
                  {tAuth("reauthResend")}
                </button>
                <p role="status" className="font-body text-meta text-text-secondary">
                  {codeResent ? tAuth("reauthResent") : ""}
                </p>
              </div>
            </div>
          )}

          {error && <AuthError>{error}</AuthError>}

          <KButton type="submit" size="lg" loading={saving} keepFocus className="mt-2 w-full">
            {tAuth("savePassword")}
          </KButton>
        </form>
      )}
    </AuthShell>
  );
}
