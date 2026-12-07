"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { KButton } from "@/components/ui/KButton";
import { KInput } from "@/components/ui/KInput";
import { Logo } from "@/components/layout/Logo";
import { isDemoUser } from "@/lib/demo";
import { getAuthErrorKeyFromError } from "@/lib/utils/auth-errors";
import { resolveAuthNext } from "@/lib/utils/safe-redirect";
import { AuthShell } from "../login/AuthShell";
import { getSupabase } from "@/lib/supabase/lazy";
import { PasswordField } from "../login/PasswordField";
import { AuthError } from "../login/AuthError";

type Status = "checking" | "ready" | "invalid" | "demo" | "done";
/** Qué pasó con las demás sesiones al terminar (A8). */
type Others = "closed" | "open" | "kept";


interface ResetPasswordFormProps {
  locale: string;
}

/**
 * Pantalla "Elige una contraseña nueva" (R1).
 *
 * Necesita una sesión: la deja el canje del enlace de recuperación en
 * `/api/auth/callback`, o es la del usuario que viene de Ajustes. También
 * escucha `PASSWORD_RECOVERY`, por si el enlace llega en formato implícito
 * (`#access_token=…`) y la sesión aparece después de montar.
 *
 * Sin sesión → "el enlace ya no sirve" con un botón para pedir otro.
 * La cuenta demo no puede cambiarla (la comparte todo el mundo).
 *
 * Q10: con «Secure password change» activado en Supabase, una sesión de más
 * de 24 h no basta: `updateUser` responde `reauthentication_needed`, se pide
 * un código por correo (`reauthenticate()`) y se reintenta con él (`nonce`).
 * Con el ajuste apagado, o con la sesión recién abierta por el enlace de
 * recuperación, ese paso no aparece.
 *
 * A8: cerrar la sesión en los demás dispositivos es una casilla, marcada de
 * entrada; si se desmarca, el final lo dice.
 */
export function ResetPasswordForm({ locale }: ResetPasswordFormProps) {
  const tAuth = useTranslations("auth");
  const tErrors = useTranslations("errors");
  const router = useRouter();
  const searchParams = useSearchParams();
  const dest = resolveAuthNext(searchParams.get("next"), locale);

  const [status, setStatus] = useState<Status>("checking");
  const [password, setPassword] = useState("");
  const [repeat, setRepeat] = useState("");
  const [signOutOthers, setSignOutOthers] = useState(true);
  const [others, setOthers] = useState<Others>("closed");
  const [needsCode, setNeedsCode] = useState(false);
  const [code, setCode] = useState("");
  const [codeResent, setCodeResent] = useState(false);
  const [sendingCode, setSendingCode] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<{ password?: string; repeat?: string; code?: string }>({});
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [email, setEmail] = useState("");

  const passwordRef = useRef<HTMLInputElement>(null);
  const repeatRef = useRef<HTMLInputElement>(null);
  const codeRef = useRef<HTMLInputElement>(null);
  const doneRef = useRef<HTMLParagraphElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    let cancelled = false;
    let unsubscribe: (() => void) | undefined;

    void (async () => {
      const supabase = await getSupabase();
      if (cancelled) return;
      const { data: listener } = supabase.auth.onAuthStateChange((event, session) => {
        if ((event === "PASSWORD_RECOVERY" || event === "SIGNED_IN") && session) {
          setStatus((prev) =>
            prev === "done" ? prev : isDemoUser(session.user) ? "demo" : "ready"
          );
        }
      });
      unsubscribe = () => listener.subscription.unsubscribe();

      const { data } = await supabase.auth.getSession();
      if (cancelled) return;
      const session = data.session;
      setEmail(session?.user?.email ?? "");
      setStatus((prev) => {
        if (prev !== "checking") return prev;
        if (!session) return "invalid";
        return isDemoUser(session.user) ? "demo" : "ready";
      });
    })();

    return () => {
      cancelled = true;
      unsubscribe?.();
    };
  }, []);

  // A39: el enlace caducado (o la cuenta demo) no es una alarma: se dice en la
  // región de estado y el foco va al título, que es donde empieza lo que hay
  // que leer. Antes, `role="alert"` nacido con el texto y el foco en `body`.
  useEffect(() => {
    if (status === "done") doneRef.current?.focus();
    else if (status === "invalid" || status === "demo") headingRef.current?.focus();
  }, [status]);

  // Q10: al pedir el código, el foco va a su campo, que lee la explicación.
  useEffect(() => {
    if (needsCode) codeRef.current?.focus();
  }, [needsCode]);

  const statusText =
    status === "checking"
      ? tAuth("checkingLink")
      : status === "invalid"
        ? tAuth("resetLinkInvalid")
        : status === "demo"
          ? tAuth("demoNoPassword")
          : "";

  function validate(): boolean {
    const errors: typeof fieldErrors = {};
    if (password.length < 8) errors.password = tErrors("passwordTooShort");
    else if (password !== repeat) errors.repeat = tErrors("passwordMismatch");
    else if (needsCode && code.trim() === "") errors.code = tErrors("codeRequired");
    setFieldErrors(errors);
    setError(null);
    setCodeResent(false);
    if (errors.password) passwordRef.current?.focus();
    else if (errors.repeat) repeatRef.current?.focus();
    else if (errors.code) codeRef.current?.focus();
    return Object.keys(errors).length === 0;
  }

  function errorText(key: ReturnType<typeof getAuthErrorKeyFromError>): string {
    return key === "somethingWentWrong" ? tErrors("authGeneric") : tErrors(key);
  }

  /** Q10: pide (o vuelve a pedir) el código de confirmación por correo. */
  async function sendCode(): Promise<boolean> {
    const supabase = await getSupabase();
    const { error: reauthError } = await supabase.auth.reauthenticate();
    if (reauthError) {
      setError(errorText(getAuthErrorKeyFromError(reauthError)));
      return false;
    }
    return true;
  }

  async function resendCode() {
    // Cada `reauthenticate()` invalida el código anterior: no se pide otro
    // mientras se guarda con el que está escrito.
    if (sendingCode || saving) return;
    setSendingCode(true);
    setError(null);
    setCodeResent(false);
    setFieldErrors((prev) => ({ ...prev, code: undefined }));
    const ok = await sendCode();
    setSendingCode(false);
    setCodeResent(ok);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (status !== "ready" || sendingCode || !validate()) return;
    setSaving(true);

    const supabase = await getSupabase();
    const { error: updateError } = await supabase.auth.updateUser(
      needsCode ? { password, nonce: code.trim() } : { password }
    );

    if (updateError) {
      const key = getAuthErrorKeyFromError(updateError);
      if (key === "sessionExpired") {
        setSaving(false);
        setStatus("invalid");
        return;
      }
      if (key === "reauthNeeded" && !needsCode) {
        // Q10: la sesión no es reciente y Supabase pide confirmar que es la
        // persona: código por correo y, al volver a guardar, se manda con él.
        const sent = await sendCode();
        setSaving(false);
        if (sent) setNeedsCode(true);
        return;
      }
      setSaving(false);
      if (needsCode && (key === "reauthCodeInvalid" || key === "reauthNeeded")) {
        setFieldErrors({ code: tErrors("reauthCodeInvalid") });
        codeRef.current?.focus();
        return;
      }
      setError(errorText(key));
      return;
    }

    // Quien recupera una contraseña puede estar echando a alguien que la
    // conocía: por eso la casilla viene marcada (A8). Un fallo aquí no deshace
    // el cambio, pero se dice (A38): no se promete lo que no ha pasado.
    if (signOutOthers) {
      const { error: othersError } = await supabase.auth
        .signOut({ scope: "others" })
        .catch((e: unknown) => ({ error: e }));
      setOthers(othersError ? "open" : "closed");
    } else {
      setOthers("kept");
    }

    setSaving(false);
    setPassword("");
    setRepeat("");
    setCode("");
    setNeedsCode(false);
    setStatus("done");
  }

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
            {others === "closed"
              ? tAuth("passwordUpdated")
              : others === "open"
                ? tAuth("passwordUpdatedOthersOpen")
                : tAuth("passwordUpdatedKeptOthers")}
          </p>
          <KButton size="lg" className="w-full" onClick={() => router.replace(dest)}>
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
                onChange={(e) => {
                  setCode(e.target.value);
                  if (fieldErrors.code) setFieldErrors((prev) => ({ ...prev, code: undefined }));
                }}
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
