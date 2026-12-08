"use client";

// ============================================================
// KULTURA — Lógica de «Elige una contraseña nueva» (R1)
//
// Sacada de `ResetPasswordForm` en la fase 8.5 (En2) para que la compartan la
// pantalla de hoy y la de «Sala» (bandera SALA_ENTRADA): las dos pintan lo
// mismo con distinta piel. Ver los comentarios de cada paso.
//
// Necesita una sesión: la deja el canje del enlace de recuperación en
// `/api/auth/callback`, o es la del usuario que viene de Ajustes. También
// escucha `PASSWORD_RECOVERY`, por si el enlace llega en formato implícito
// (`#access_token=…`) y la sesión aparece después de montar.
//
// Sin sesión → "el enlace ya no sirve". La cuenta demo no puede cambiarla (la
// comparte todo el mundo).
//
// Q10: con «Secure password change» activado en Supabase, una sesión de más
// de 24 h no basta: `updateUser` responde `reauthentication_needed`, se pide
// un código por correo (`reauthenticate()`) y se reintenta con él (`nonce`).
//
// A8: cerrar la sesión en los demás dispositivos es una casilla, marcada de
// entrada; si se desmarca, el final lo dice.
// ============================================================

import { useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { isDemoUser } from "@/lib/demo";
import { getAuthErrorKeyFromError } from "@/lib/utils/auth-errors";
import { resolveAuthNext } from "@/lib/utils/safe-redirect";
import { getSupabase } from "@/lib/supabase/lazy";

export type ResetStatus = "checking" | "ready" | "invalid" | "demo" | "done";
/** Qué pasó con las demás sesiones al terminar (A8). */
export type ResetOthers = "closed" | "open" | "kept";

export function useResetPassword(locale: string) {
  const tAuth = useTranslations("auth");
  const tErrors = useTranslations("errors");
  const router = useRouter();
  const searchParams = useSearchParams();
  const dest = resolveAuthNext(searchParams.get("next"), locale);

  const [status, setStatus] = useState<ResetStatus>("checking");
  const [password, setPassword] = useState("");
  const [repeat, setRepeat] = useState("");
  const [signOutOthers, setSignOutOthers] = useState(true);
  const [others, setOthers] = useState<ResetOthers>("closed");
  const [needsCode, setNeedsCode] = useState(false);
  const [code, setCodeValue] = useState("");
  const [codeResent, setCodeResent] = useState(false);
  const [sendingCode, setSendingCode] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<{ password?: string; repeat?: string; code?: string }>({});
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [email, setEmail] = useState("");

  const passwordRef = useRef<HTMLInputElement>(null);
  const repeatRef = useRef<HTMLInputElement>(null);
  const codeRef = useRef<HTMLInputElement>(null);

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

  // Q10: al pedir el código, el foco va a su campo, que lee la explicación.
  useEffect(() => {
    if (needsCode) codeRef.current?.focus();
  }, [needsCode]);

  function setCode(value: string) {
    setCodeValue(value);
    if (fieldErrors.code) setFieldErrors((prev) => ({ ...prev, code: undefined }));
  }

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
    setCodeValue("");
    setNeedsCode(false);
    setStatus("done");
  }

  /** El texto del final según lo que pasó con las demás sesiones (A8). */
  const doneText =
    others === "closed"
      ? tAuth("passwordUpdated")
      : others === "open"
        ? tAuth("passwordUpdatedOthersOpen")
        : tAuth("passwordUpdatedKeptOthers");

  return {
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
    finish: () => router.replace(dest),
  };
}
