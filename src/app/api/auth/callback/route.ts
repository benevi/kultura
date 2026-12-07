import { createClient } from "@/lib/supabase/server";
import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { routing } from "@/i18n/routing";
import { isValidAvatarIcon } from "@/components/icons/avatars";
import { isDemoUser } from "@/lib/demo";
import { localeFromPath, resolveAuthNext } from "@/lib/utils/safe-redirect";
import { needsOnboarding } from "@/lib/account/account-state";
import { parseAttribution, type AttributionParams } from "@/lib/analytics/attribution";
import { recordSignup } from "@/lib/analytics/signup";
import {
  authLinkKind,
  failSuffix,
  getCallbackErrorCode,
  getProviderErrorCode,
  type AuthErrorLike,
  type CallbackErrorCode,
} from "@/lib/utils/auth-errors";
import { isSameOriginRequest } from "@/lib/utils/same-origin";

/** Tipos de enlace del correo que se canjean aquí (el resto no los enviamos). */
const OTP_TYPES: readonly EmailOtpType[] = ["signup", "email", "recovery", "email_change"];

function isOtpType(value: string | null): value is EmailOtpType {
  return value !== null && (OTP_TYPES as readonly string[]).includes(value);
}

type ServerClient = Awaited<ReturnType<typeof createClient>>;

/**
 * Personaje elegido en el alta (E-AVATAR-ICONS). Desde Q12 se elige en la
 * bienvenida, pero las altas hechas antes aún pueden traerlo en los metadatos
 * del `signUp` (enlace de confirmación sin abrir): se aplica aquí, al primer
 * canje. Solo si el perfil aún no tiene personaje, y se borra de los metadatos
 * para no reaplicarlo después (p. ej. si el usuario lo quita en Ajustes). Un
 * fallo nunca impide entrar: el personaje se puede cambiar en Ajustes.
 */
type SessionUser = NonNullable<Awaited<ReturnType<ServerClient["auth"]["getUser"]>>["data"]["user"]>;

async function applySignupAvatar(supabase: ServerClient, user: SessionUser | null): Promise<void> {
  try {
    const icon = user?.user_metadata?.avatar_icon;
    if (!user || icon === undefined || icon === null) return;
    if (isValidAvatarIcon(icon) && !isDemoUser(user)) {
      await supabase
        .from("users")
        .update({ avatar_icon: icon })
        .eq("id", user.id)
        .is("avatar_icon", null);
    }
    await supabase.auth.updateUser({ data: { avatar_icon: null } });
  } catch {
    // Columna sin migrar, red… nada que enseñar.
  }
}

/**
 * ¿Cuenta sin onboarding? (F-12). Cualquier fallo → no: entrar nunca depende
 * de esto, y el onboarding se puede saltar.
 */
async function shouldWelcome(supabase: ServerClient, user: SessionUser | null): Promise<boolean> {
  try {
    return user ? await needsOnboarding(supabase, user) : false;
  } catch {
    return false;
  }
}

async function sessionUser(supabase: ServerClient): Promise<SessionUser | null> {
  try {
    const { data } = await supabase.auth.getUser();
    return data.user ?? null;
  } catch {
    return null;
  }
}

/**
 * Solo una cuenta creada en ESTA alta registra el alta y acepta invitaciones:
 * creada hace menos de 10 minutos, o (enlace de confirmación del alta,
 * `type=signup`) con el correo confirmado hace menos de 10 minutos. Una
 * cuenta antigua que aún no terminó el onboarding no puede "reabrir" el alta
 * con `?ref=X&inv=…` y hacerse amiga de X.
 */
const FRESH_ACCOUNT_MS = 10 * 60 * 1000;

function isRecent(iso: string | null | undefined): boolean {
  const t = Date.parse(iso ?? "");
  const age = Date.now() - t;
  // Un minuto de margen por si el reloj de Supabase va algo adelantado.
  return Number.isFinite(t) && age > -60_000 && age < FRESH_ACCOUNT_MS;
}

function isFreshAccount(user: SessionUser, confirmedSignup = false): boolean {
  return isRecent(user.created_at) || (confirmedSignup && isRecent(user.email_confirmed_at));
}

/** Lo más que espera el alta por la atribución y la invitación (nunca bloquea entrar). */
const SIGNUP_BUDGET_MS = 3000;

/**
 * D-12 / CRE-7: primera entrada de una cuenta nueva → atribución (`utm_*`,
 * `ref`), evento `signup_completed` y amistad con quien invitó (si el enlace
 * venía firmado). Con un tope de tiempo y sin lanzar: entrar va primero.
 */
async function recordNewAccount(
  supabase: ServerClient,
  user: SessionUser,
  attribution: AttributionParams,
): Promise<void> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([
      recordSignup(supabase, user, attribution),
      new Promise<void>((resolve) => {
        timer = setTimeout(resolve, SIGNUP_BUDGET_MS);
      }),
    ]);
  } catch {
    // Medir nunca impide entrar.
  } finally {
    clearTimeout(timer);
  }
}

/** Locale de la vuelta: el del `next`, si no el de la cookie de next-intl. */
function pickLocale(request: NextRequest, rawNext: string | null): string {
  const fromNext = localeFromPath(rawNext);
  if (fromNext) return fromNext;
  const fromCookie = request.cookies.get("NEXT_LOCALE")?.value ?? null;
  if (fromCookie && (routing.locales as readonly string[]).includes(fromCookie)) return fromCookie;
  return routing.defaultLocale;
}

/**
 * Route Handler: vuelta de Google y de los enlaces del correo.
 *
 * Admite las dos formas de enlace:
 *  - `?code=` (PKCE): Google, y las plantillas por defecto de Supabase
 *    (`{{ .ConfirmationURL }}`). Solo funciona en el MISMO navegador que pidió
 *    el correo, porque el `code_verifier` vive en una cookie.
 *  - `?token_hash=&type=`: las plantillas propias. Funciona en cualquier
 *    navegador, que es lo que hace falta para la recuperación de contraseña
 *    cuando el correo se abre en la app de Gmail.
 *
 * `next` se sanea (`resolveAuthNext`): solo rutas internas y nunca de vuelta al
 * login. Una recuperación va SIEMPRE a la pantalla de contraseña nueva.
 *
 * Con "Secure email change" el PRIMER enlace (de las dos direcciones) vuelve
 * con `?message=Confirmation link accepted…` y sin código: no es un error,
 * se va al destino (Ajustes ya explica que falta confirmar la otra).
 * Cualquier fallo vuelve a `/{locale}/login?error=<código>`, que el login
 * muestra con un texto propio.
 */
export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);
  const rawNext = searchParams.get("next");
  const locale = pickLocale(request, rawNext);
  const type = searchParams.get("type");
  // D-12: `utm_*`, `ref` e `inv` llegan como parámetros de esta URL, que
  // arma el login (vuelta de Google, enlace del correo y alta inmediata).
  const attribution = parseAttribution(searchParams);
  // `flow=signup` solo desde la propia web: una imagen o un enlace de otro
  // sitio no puede "aceptar" una invitación en nombre de una cuenta recién
  // creada (CSRF).
  const signupFlow = searchParams.get("flow") === "signup" && isSameOriginRequest(request, origin, { allowReferer: true });
  // A11: vuelta del login con contraseña. Solo decide si toca la bienvenida
  // (no registra altas ni invitaciones), y solo desde la propia web, como
  // `flow=signup`: otro sitio no puede hacer que se toque la sesión.
  const loginFlow = searchParams.get("flow") === "login" && isSameOriginRequest(request, origin, { allowReferer: true });

  // A15: el login necesita saber qué enlace era para ofrecer la salida buena:
  // pedir otro (recuperar) o reenviar la confirmación (alta).
  const linkKind = authLinkKind(type, resolveAuthNext(rawNext, locale), searchParams.get("link"));
  // A36: con la plantilla por defecto (PKCE) la recuperación no trae `type`:
  // el login marca sus enlaces con `link=recovery`, y tampoco pasan por la
  // bienvenida. Solo el enlace del correo: un `next` a /reset-password en una
  // vuelta de Google no se salta el alta.
  const recovery = type === "recovery" || (searchParams.get("link") === "recovery" && !loginFlow && !signupFlow);
  const fail = (code: CallbackErrorCode) =>
    NextResponse.redirect(`${origin}/${locale}/login?error=${code}${failSuffix(code, linkKind)}`);
  const done = async (supabase?: ServerClient) => {
    let welcome = false;
    if (supabase && !recovery && type !== "email_change") {
      const user = await sessionUser(supabase);
      await applySignupAvatar(supabase, user);
      welcome = await shouldWelcome(supabase, user);
      // El alta inmediata por correo (D-08) llega aquí desde el login justo
      // después de `signUp`: es una cuenta nueva aunque falle la lectura del
      // estado de onboarding, y sigue yendo a /welcome como antes.
      if (signupFlow && user && !isDemoUser(user) && isFreshAccount(user)) welcome = true;
      if (!loginFlow && welcome && user && isFreshAccount(user, type === "signup")) {
        await recordNewAccount(supabase, user, attribution);
      }
    }
    const next = recovery ? `/${locale}/reset-password` : resolveAuthNext(rawNext, locale);
    // CRE-6: las cuentas nuevas (correo confirmado o primera vez con Google)
    // pasan por el onboarding, que termina en el destino original.
    const target =
      welcome && !next.startsWith(`/${locale}/welcome`)
        ? `/${locale}/welcome?next=${encodeURIComponent(next)}`
        : next;
    return NextResponse.redirect(`${origin}${target}`);
  };

  // Supabase devuelve aquí los errores del enlace (caducado, ya usado…).
  const providerError = getProviderErrorCode(
    searchParams.get("error_code"),
    searchParams.get("error")
  );
  if (providerError) return fail(providerError);

  const code = searchParams.get("code");
  const tokenHash = searchParams.get("token_hash");

  if (!code && !tokenHash && searchParams.get("message")) return done();

  // Alta inmediata (confirmación desactivada, D-08): `signUp` ya abrió la
  // sesión en el navegador; aquí solo se registra el alta y se va a /welcome.
  // Sin sesión, al destino como cualquier otra vuelta (que pedirá entrar).
  if (!code && !tokenHash && signupFlow) return done(await createClient());

  // Entrar con contraseña (A11): la sesión ya está abierta en el navegador;
  // aquí solo se decide si va antes a la bienvenida.
  if (!code && !tokenHash && loginFlow) return done(await createClient());

  if (tokenHash) {
    if (!isOtpType(type)) return fail("auth_callback_error");
    const supabase = await createClient();
    const { error } = await supabase.auth
      .verifyOtp({ type, token_hash: tokenHash })
      .catch((e: unknown) => ({ error: e as AuthErrorLike }));
    return error ? fail(getCallbackErrorCode(error)) : done(supabase);
  }

  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth
      .exchangeCodeForSession(code)
      .catch((e: unknown) => ({ error: e as AuthErrorLike }));
    return error ? fail(getCallbackErrorCode(error)) : done(supabase);
  }

  return fail("auth_callback_error");
}

