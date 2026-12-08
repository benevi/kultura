import { useState, useEffect, useRef, useMemo } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import {
  callbackErrorKey,
  getAuthErrorKeyFromError,
  type AuthErrorKey,
  type AuthErrorLike,
} from "@/lib/utils/auth-errors";
import { resolveAuthNext, safeInternalPath } from "@/lib/utils/safe-redirect";
import { getSupabase } from "@/lib/supabase/lazy";
import { TERMS_VERSION } from "@/lib/account/identity";
import { chromeIntentUrl, detectInAppBrowser, type InAppBrowser } from "@/lib/auth/in-app-browser";
import {
  attributionEntries,
  parseAttribution,
  toStoredAttribution,
  type AttributionParams,
} from "@/lib/analytics/attribution";
import { unsubscribeCurrentDevice } from "@/lib/push/client";
import { clearAllProgress } from "@/lib/import/import-storage";
import { isDemoUser } from "@/lib/demo";
import { hardNavigate } from "@/lib/utils/hard-navigate";

// KULTURA — Lógica de Entrar / Crear cuenta / Recuperar (rescate F0, §7.3).
//
// Sacada tal cual de `app/[locale]/login/LoginPage.tsx` para que la UI v2 la
// reutilice: modo y destino desde la URL, atribución (D-12), validación, envío
// a Supabase y reenvío con cuenta atrás. El componente solo pinta. El
// personaje ya no se elige aquí: va en el paso del nombre de /welcome (Q12).

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type Mode = "login" | "register" | "reset";

/** Qué correo se acaba de enviar (pantalla "Revisa tu correo"). */
export type SentKind = "signup" | "reset";

/** Espera entre reenvíos: Supabase rechaza un segundo correo antes de 60 s. */
export const RESEND_COOLDOWN_SECONDS = 60;

interface FormState {
  email: string;
  password: string;
  error: string | null;
  errorKey: AuthErrorKey | null;
  fieldErrors: { email?: string; password?: string; terms?: string };
  loading: boolean;
}

const EMPTY_FORM: FormState = {
  email: "",
  password: "",
  error: null,
  errorKey: null,
  fieldErrors: {},
  loading: false,
};

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/**
 * A37: algo@dominio.tld, sin espacios y sin puntos vacíos en el dominio
 * (`a@.` y `a@b.` no pasan). Lo demás lo decide Supabase.
 */
const EMAIL_RE = /^[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+$/;

export function isValidEmail(email: string): boolean {
  return EMAIL_RE.test(email);
}


/**
 * Origen al que Supabase debe devolver al usuario tras OAuth o el correo.
 *
 * Manda SIEMPRE el origen real del navegador: `NEXT_PUBLIC_SITE_URL` apunta al
 * dominio canónico de producción, así que tenerlo por delante hacía que un
 * login desde un preview de Vercel (o desde localhost) acabase autenticando en
 * producción — la sesión nunca volvía al despliegue en el que estabas probando.
 * El env var queda solo como red de seguridad para un render sin `window`.
 *
 * Recordatorio de configuración: cada origen desde el que se inicie sesión debe
 * estar en la allowlist de "Redirect URLs" de Supabase Auth (los previews de
 * Vercel admiten comodín).
 */
function authOrigin(): string {
  if (typeof window !== "undefined") return window.location.origin;
  return process.env.NEXT_PUBLIC_SITE_URL ?? "";
}

/**
 * URL del callback con el destino final ya saneado. D-12: la atribución del
 * alta (`utm_*`, `ref`, `inv`) viaja también aquí, para Google y para el
 * enlace del correo, sin guardar nada en el navegador.
 */
function callbackUrl(
  next: string,
  attribution?: AttributionParams,
  flow?: "signup" | "login",
  link?: "signup" | "recovery"
): string {
  const params = new URLSearchParams({ next });
  if (attribution) for (const [key, value] of attributionEntries(attribution)) params.set(key, value);
  if (flow) params.set("flow", flow);
  // A15: enlace del correo de alta (si caduca, el login ofrece reenviarlo) o
  // de recuperar (A36: no pasa por la bienvenida aunque no traiga `type`).
  if (link) params.set("link", link);
  return `${authOrigin()}/api/auth/callback?${params.toString()}`;
}

/** Tope de espera para registrar el alta antes de ir al onboarding. */
const SIGNUP_RECORD_TIMEOUT_MS = 3500;

/**
 * Alta inmediata (D-08): avisa al callback, con la sesión recién abierta, para
 * que guarde la atribución, registre `signup_completed` y aplique la
 * invitación. No cambia la navegación (sigue yendo a /welcome) y un fallo o
 * una espera larga nunca la frenan.
 */
async function recordImmediateSignup(next: string, attribution: AttributionParams): Promise<void> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([
      fetch(callbackUrl(next, attribution, "signup"), {
        credentials: "same-origin",
        redirect: "manual",
        keepalive: true,
      }),
      new Promise<void>((resolve) => {
        timer = setTimeout(resolve, SIGNUP_RECORD_TIMEOUT_MS);
      }),
    ]);
  } catch {
    // Sin red o bloqueado: el alta ya está hecha; solo se pierde la medida.
  } finally {
    clearTimeout(timer);
  }
}

/** Onboarding (CRE-6) con el destino final como `next`. */
export function welcomeHref(locale: string, dest: string): string {
  return `/${locale}/welcome?next=${encodeURIComponent(dest)}`;
}

/** "9 de noviembre de 2026" / "November 9, 2026". */
function formatDay(iso: string, locale: string): string {
  return new Intl.DateTimeFormat(locale === "en" ? "en-GB" : "es-ES", {
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date(iso));
}

/** Ejecuta tras el primer pintado sin competir con él (REN-9). */
function afterPaint(fn: () => void): () => void {
  if (typeof window !== "undefined" && "requestIdleCallback" in window) {
    const id = window.requestIdleCallback(fn, { timeout: 1500 });
    return () => window.cancelIdleCallback(id);
  }
  const id = setTimeout(fn, 0);
  return () => clearTimeout(id);
}

// ---------------------------------------------------------------------------
// Hook
// ---------------------------------------------------------------------------

export interface AuthFlowOptions {
  /**
   * Al cambiar de modo, conservar el correo escrito (WCAG 3.3.7): de «Entrar»
   * a «¿Olvidaste tu contraseña?» es el mismo proceso. Solo la entrada en
   * «Sala» (En1); la de hoy lo borra, como siempre.
   */
  keepEmail?: boolean;
}

export function useAuthFlow(locale: string, { keepEmail = false }: AuthFlowOptions = {}) {
  const tAuth = useTranslations("auth");
  const tErrors = useTranslations("errors");
  const router = useRouter();
  const searchParams = useSearchParams();

  const rawMode = searchParams.get("mode");
  const mode: Mode =
    rawMode === "register" || rawMode === "reset" ? rawMode : "login";

  // Destino tras entrar: el `next` saneado, o el inicio (CRE-5).
  const rawNext = searchParams.get("next");
  const safeNext = safeInternalPath(rawNext, "");
  const dest = resolveAuthNext(rawNext, locale);
  // D-12: de dónde viene el alta (por la URL; nada en cookies ni almacenamiento).
  const attribution = useMemo(() => parseAttribution(searchParams), [searchParams]);

  // E-DEMO: `/api/auth/demo` vuelve aquí si la demo no está disponible; el
  // callback de auth, con su propio código de error (R1a). Antes el segundo
  // caso no se mostraba y el fallo era invisible.
  const errorParam = searchParams.get("error");
  const callbackKey = callbackErrorKey(errorParam);
  // ROJO-7: vuelta de Ajustes tras borrar la cuenta (o programar el borrado).
  const accountParam = searchParams.get("account");
  const purgeAt = searchParams.get("purge_at");
  const accountNotice =
    accountParam === "deletion_scheduled" && purgeAt && !Number.isNaN(Date.parse(purgeAt))
      ? tAuth("deletionScheduled", { date: formatDay(purgeAt, locale) })
      : accountParam === "deleted"
        ? tAuth("accountDeleted")
        : null;

  // A15: el enlace caducado dice qué hacer según de dónde venía (el callback
  // añade `mode=reset` si era de recuperar y `resend=1` si era de confirmar).
  const expiredKey =
    callbackKey === "authLinkExpired"
      ? mode === "reset"
        ? "authLinkExpiredReset"
        : searchParams.get("resend") === "1"
          ? "authLinkExpiredConfirm"
          : callbackKey
      : callbackKey;
  const initialError =
    errorParam === "demo_unavailable"
      ? tAuth("demoUnavailable")
      : expiredKey
        ? tErrors(expiredKey)
        : null;

  const [form, setForm] = useState<FormState>({
    ...EMPTY_FORM,
    error: initialError,
    // Con la confirmación caducada se ofrece reenviarla, como al entrar sin confirmar.
    errorKey: expiredKey === "authLinkExpiredConfirm" ? "emailNotConfirmed" : EMPTY_FORM.errorKey,
  });
  const [sent, setSent] = useState<SentKind | null>(null);
  const [cooldown, setCooldown] = useState(0);
  const [resending, setResending] = useState(false);
  const [resent, setResent] = useState(false);

  // ROJO-10: hasta hidratar, el botón no envía. Sin JS el formulario no hace
  // nada en vez de recargar la página con los datos en la URL.
  const [hydrated, setHydrated] = useState(false);
  const [inApp, setInApp] = useState<InAppBrowser | null>(null);
  const [intentHref, setIntentHref] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const termsRef = useRef<HTMLInputElement>(null);

  // SEG-7: casilla obligatoria de edad y términos en el registro por email.
  const [termsAccepted, setTermsAccepted] = useState(false);
  const sentHeadingRef = useRef<HTMLHeadingElement>(null);

  // Tras entrar se navega fuera (A11) con el botón cargando; si el navegador
  // devuelve esta página desde su caché al ir atrás, el botón vuelve a valer.
  useEffect(() => {
    const onShow = (e: PageTransitionEvent) => {
      if (e.persisted) setForm((prev) => ({ ...prev, loading: false }));
    };
    window.addEventListener("pageshow", onShow);
    return () => window.removeEventListener("pageshow", onShow);
  }, []);

  useEffect(() => {
    setHydrated(true);
    const detected = detectInAppBrowser(window.navigator.userAgent);
    setInApp(detected);
    if (detected?.android) setIntentHref(chromeIntentUrl(window.location.href));
  }, []);

  // Sesión ya abierta y enlaces de recuperación antiguos, tras el primer
  // pintado (REN-9):
  //  - al entrar con sesión → al destino;
  //  - en `mode=reset` con sesión → a la pantalla de contraseña nueva. Es
  //    donde aterrizan los correos de recuperación enviados antes de existir
  //    esa pantalla (`next=/login?mode=reset`): con sesión abierta y sin forma
  //    de cambiar la contraseña (R1).
  //  - `PASSWORD_RECOVERY` (enlace en formato implícito) → misma pantalla.
  // En el registro no se redirige: se puede crear otra cuenta desde la demo.
  useEffect(() => {
    let cancelled = false;
    let unsubscribe: (() => void) | undefined;
    const cancelIdle = afterPaint(() => {
      void (async () => {
        const supabase = await getSupabase();
        if (cancelled) return;
        const { data: listener } = supabase.auth.onAuthStateChange((event) => {
          if (event === "PASSWORD_RECOVERY") router.replace(`/${locale}/reset-password`);
        });
        unsubscribe = () => listener.subscription.unsubscribe();
        if (mode === "register") return;
        const { data } = await supabase.auth.getSession();
        if (cancelled || !data.session) return;
        router.replace(mode === "reset" ? `/${locale}/reset-password` : dest);
      })();
    });
    return () => {
      cancelled = true;
      cancelIdle();
      unsubscribe?.();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode]);

  // Reset state when mode changes — solo cuando CAMBIA, no en el montaje: ahí
  // borraría el aviso de `initialError` (E-DEMO) antes de que se llegue a ver.
  // Se compara con el modo anterior y no con un "ya montado" porque el modo
  // estricto de React ejecuta los efectos dos veces al montar.
  const prevMode = useRef(mode);
  useEffect(() => {
    if (prevMode.current === mode) return;
    prevMode.current = mode;
    setForm(keepEmail ? (prev) => ({ ...EMPTY_FORM, email: prev.email }) : EMPTY_FORM);
    setSent(null);
    setResent(false);
  }, [mode, keepEmail]);

  // Cuenta atrás del reenvío.
  useEffect(() => {
    if (cooldown <= 0) return;
    const id = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(id);
  }, [cooldown]);

  // Al pasar a "Revisa tu correo", el foco va al título para que el lector de
  // pantalla lo anuncie (ACC-3). Al volver con «Usar otro correo», al campo
  // del correo (A16): el botón pulsado desaparece y el foco caía a `body`.
  const focusEmailOnBack = useRef(false);
  useEffect(() => {
    if (sent) sentHeadingRef.current?.focus();
    else if (focusEmailOnBack.current) {
      focusEmailOnBack.current = false;
      emailRef.current?.focus();
      // Lo que se escriba sustituye al correo anterior.
      emailRef.current?.select();
    }
  }, [sent]);

  // -------------------------------------------------------------------------
  // Field helpers
  // -------------------------------------------------------------------------

  /** A37: escribir en un campo quita su error (el resto se queda). */
  function setField(key: "email" | "password", value: string) {
    setForm((prev) => ({
      ...prev,
      [key]: value,
      fieldErrors: prev.fieldErrors[key] ? { ...prev.fieldErrors, [key]: undefined } : prev.fieldErrors,
    }));
  }

  function fail(error: AuthErrorLike | null) {
    const key = getAuthErrorKeyFromError(error);
    // A15: el fallo sin nombre dice qué hacer (conexión), no «se nos ha escapado».
    // Q9 (A10): en el alta no se confirma que el correo tenga cuenta; se dice
    // qué hacer en los dos casos (con la confirmación apagada, D-08, un correo
    // nuevo entra directamente, así que el resultado no puede ser idéntico).
    const text =
      key === "somethingWentWrong"
        ? tErrors("authGeneric")
        : key === "userAlreadyExists" && mode === "register"
          ? tErrors("signupEmailUnavailable")
          : tErrors(key);
    setForm((prev) => ({ ...prev, loading: false, error: text, errorKey: key }));
  }

  function showSent(kind: SentKind) {
    setForm((prev) => ({ ...prev, loading: false, error: null, errorKey: null }));
    setResent(false);
    setSent(kind);
    setCooldown(RESEND_COOLDOWN_SECONDS);
  }

  // -------------------------------------------------------------------------
  // Validation
  // -------------------------------------------------------------------------

  function validate(): boolean {
    const fieldErrors: FormState["fieldErrors"] = {};

    if (!isValidEmail(form.email)) {
      fieldErrors.email = tErrors("invalidEmail");
    }

    // A37: el mínimo de 8 solo al crear la contraseña; al entrar basta con
    // que no esté vacía (una cuenta antigua puede tener una más corta).
    if (mode === "register" && form.password.length < 8) {
      fieldErrors.password = tErrors("passwordTooShort");
    } else if (mode === "login" && form.password === "") {
      fieldErrors.password = tErrors("passwordRequired");
    }

    if (mode === "register" && !termsAccepted) {
      fieldErrors.terms = tAuth("termsRequired");
    }

    setForm((prev) => ({ ...prev, fieldErrors, error: null, errorKey: null }));

    // ACC-3: el foco va al primer campo con error.
    if (fieldErrors.email) emailRef.current?.focus();
    else if (fieldErrors.password) passwordRef.current?.focus();
    else if (fieldErrors.terms) {
      // A39: la casilla no anuncia su error (`role="alert"`): lo lee como
      // descripción al recibir el foco, así que el foco llega DESPUÉS de pintar
      // el error; si ya lo tenía (Intro sobre ella), se le quita y se le devuelve.
      requestAnimationFrame(() => {
        const box = termsRef.current;
        if (!box) return;
        if (document.activeElement === box) box.blur();
        box.focus();
      });
    }

    return Object.keys(fieldErrors).length === 0;
  }

  // -------------------------------------------------------------------------
  // Submit handlers
  // -------------------------------------------------------------------------

  async function handleLogin() {
    const supabase = await getSupabase();
    const { error } = await supabase.auth.signInWithPassword({
      email: form.email,
      password: form.password,
    });

    if (error) return fail(error);

    // A11: quien entra con contraseña y no ha hecho la bienvenida pasa por
    // ella, igual que con Google o el enlace del correo. Lo decide el
    // callback en el servidor (misma comprobación); navegación completa
    // porque es una ruta de la API que responde con una redirección.
    hardNavigate(callbackUrl(dest, undefined, "login"));
  }

  async function handleRegister() {
    const supabase = await getSupabase();
    // A35: la demo se cierra antes (no puede quedar abierta bajo la cuenta
    // nueva); otra cuenta real, no: si el alta falla, sigue dentro. F-33: sin
    // llevarse los avisos push de la cuenta anterior.
    const { data: before } = await supabase.auth.getSession();
    const previous = before.session?.user ?? null;
    if (previous && isDemoUser(previous)) await leaveAccount(supabase);
    const { error, data } = await supabase.auth.signUp({
      email: form.email,
      password: form.password,
      options: {
        // R2: sin esto el enlace de confirmación volvía a la Site URL sin
        // canjear el código. El idioma viaja a los metadatos para que las
        // plantillas del correo salgan en el idioma del alta.
        emailRedirectTo: callbackUrl(dest, attribution, undefined, "signup"),
        // SEG-7: la aceptación la convierte en `terms_accepted_at` el
        // disparador `handle_new_user` (con la hora del servidor).
        data: {
          locale,
          terms_accepted: true,
          terms_version: TERMS_VERSION,
          // D-12: canal del alta (utm, ref o direct), sin la firma `inv`.
          // Solo de paso hasta el primer canje: el callback lo pasa al
          // evento `signup_completed` y lo borra de aquí (Q11).
          attribution: toStoredAttribution(attribution),
        },
      },
    });

    if (error) return fail(error);

    if (data.session) {
      // La cuenta nueva ha sustituido a otra real (A35): se limpia lo del
      // dispositivo que era de la anterior.
      if (previous && !isDemoUser(previous)) {
        await unsubscribeCurrentDevice();
        clearAllProgress();
      }
      // Confirmación desactivada (D-08): alta inmediata, y al onboarding
      // (CRE-6), que termina en el destino original.
      await recordImmediateSignup(dest, attribution);
      router.replace(welcomeHref(locale, dest));
    } else {
      showSent("signup");
    }
  }

  /** Sale de la cuenta abierta (la demo) sin dejar sus avisos push ni su avance. */
  async function leaveAccount(supabase: Awaited<ReturnType<typeof getSupabase>>) {
    await unsubscribeCurrentDevice();
    clearAllProgress();
    await supabase.auth.signOut();
  }

  async function handleGoogleLogin() {
    setForm((prev) => ({ ...prev, loading: true, error: null, errorKey: null }));
    const supabase = await getSupabase();
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: callbackUrl(dest, attribution) },
    });

    // Éxito → el navegador redirige a Google, no hay nada más que hacer aquí.
    if (error) fail(error);
  }

  async function handleReset() {
    const supabase = await getSupabase();
    // R1: el enlace lleva a la pantalla de contraseña nueva, no de vuelta a
    // este formulario (que solo volvía a pedir el correo).
    const { error } = await supabase.auth.resetPasswordForEmail(form.email, {
      redirectTo: callbackUrl(`/${locale}/reset-password`, undefined, undefined, "recovery"),
    });

    if (error) return fail(error);
    showSent("reset");
  }

  /** Reenvía el último correo (confirmación o recuperación). */
  async function handleResend(kind: SentKind) {
    // Sin un correo válido no hay a quién reenviar (se llega aquí también desde
    // un enlace caducado, con el campo vacío): se pide en el campo y el aviso
    // con su botón se queda.
    if (!isValidEmail(form.email)) {
      setForm((prev) => ({ ...prev, fieldErrors: { ...prev.fieldErrors, email: tErrors("invalidEmail") } }));
      emailRef.current?.focus();
      return;
    }
    setResending(true);
    setResent(false);
    // Un fallo repetido con el mismo texto se vuelve a anunciar (la caja se
    // monta de nuevo) y un reintento bueno no deja el error viejo a la vista.
    setForm((prev) => ({ ...prev, error: null, errorKey: null }));
    const supabase = await getSupabase();
    const { error } =
      kind === "signup"
        ? await supabase.auth.resend({
            type: "signup",
            email: form.email,
            options: { emailRedirectTo: callbackUrl(dest, attribution, undefined, "signup") },
          })
        : await supabase.auth.resetPasswordForEmail(form.email, {
            redirectTo: callbackUrl(`/${locale}/reset-password`, undefined, undefined, "recovery"),
          });
    setResending(false);

    if (error) return fail(error);
    if (sent) {
      setResent(true);
      setCooldown(RESEND_COOLDOWN_SECONDS);
    } else {
      showSent(kind);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (form.loading || !hydrated || !validate()) return;

    setForm((prev) => ({ ...prev, loading: true, error: null, errorKey: null }));

    if (mode === "login") await handleLogin();
    else if (mode === "register") await handleRegister();
    else await handleReset();
  }

  async function copyLink() {
    try {
      await window.navigator.clipboard.writeText(window.location.href);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  /** Enlace a otro modo conservando el destino (`next`). */
  function modeHref(nextMode: Mode): string {
    const params = new URLSearchParams();
    if (nextMode !== "login") params.set("mode", nextMode);
    if (safeNext) params.set("next", safeNext);
    for (const [key, value] of attributionEntries(attribution)) params.set(key, value);
    const query = params.toString();
    return query ? `/login?${query}` : "/login";
  }

  /** Vuelve del «Revisa tu correo» al formulario para usar otro correo. */
  function backToForm() {
    focusEmailOnBack.current = true;
    setSent(null);
    setForm((prev) => ({ ...prev, password: "", error: null, errorKey: null }));
  }

  /** Casilla de términos: al marcarla se quita su error (SEG-7). */
  function changeTerms(checked: boolean) {
    setTermsAccepted(checked);
    if (checked && form.fieldErrors.terms) {
      setForm((prev) => ({ ...prev, fieldErrors: { ...prev.fieldErrors, terms: undefined } }));
    }
  }

  return {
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
  };
}
