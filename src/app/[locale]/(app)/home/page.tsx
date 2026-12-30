// ============================================================
// KULTURA — /home (Server Component)
// ============================================================

import { Suspense } from 'react'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { redirect } from 'next/navigation'
import { HeroSection } from '@/components/home/HeroSection'
import { ContinueRow } from '@/components/home/ContinueRow'
import { AiRecommendations } from '@/components/home/AiRecommendations'
import { PopularInCircle } from '@/components/home/PopularInCircle'
import { GenreNews } from '@/components/home/GenreNews'
import { getLocale, getTranslations } from 'next-intl/server'
import { MIN_LIBRARY_ITEMS, readTodayAiRecommendations } from '@/lib/claude/recommendations'
import { getStarterItems } from '@/lib/recommendations/starter'
import type { Metadata } from 'next'
import type { HeroItem } from '@/components/home/HeroSection'
import { Link } from '@/i18n/navigation'
import { generatedUsername, initialsFor, purgeDate } from '@/lib/account/identity'
import { readAccountState } from '@/lib/account/account-state'
import { createLogger } from '@/lib/logger'
import { localizeHeroSynopsis } from '@/lib/media/hero-synopsis'
import { progressFromRow, type ProgressValue } from '@/lib/library/progress'
import { salaInicioEnabled } from '@/lib/flags/sala'
import {
  SalaHomeActivitySkeletonLazy,
  SalaHomeCircleLazy,
  SalaHomeContinueLazy,
  SalaHomeForYouLazy,
  SalaHomeDeletionLazy,
  SalaHomeHeroLazy,
  SalaHomeStartLazy,
  SalaHomeNewsLazy,
  SalaHomeTitleLazy,
  SalaHomeTonightSkeletonLazy,
} from '@/components/home/sala/SalaHomeLazy'
import {
  FriendsActivity,
  FriendsActivitySkeleton,
  TonightOnMyPlatforms,
  TonightSkeleton,
} from './sections'
import { readRatingScale } from '@/lib/library/scale'

// TXT-5: el título iba fijo en español también en /en.
export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('home')
  return { title: t('title') }
}

/**
 * Lo popular para una cuenta sin señal (E-INICIO-ARRANQUE). Va en su propio
 * componente de servidor dentro de <Suspense>: con la caché de la muestra fría
 * (o una muestra incompleta, que no se guarda) puede tardar varios segundos y
 * Inicio no debe esperarla. Mientras, el esqueleto. No gasta IA.
 */
async function StarterForYou({ locale, sala = false }: { locale: string; sala?: boolean }) {
  const starter = await getStarterItems(locale).catch(() => [])
  // Sin muestra, el botón de siempre: la ruta también sabe devolver lo popular.
  const items = starter.length > 0 ? starter : undefined
  // Fase 8.5 I2b-2: con «Sala», la misma sección con su vista (`SalaHomeForYou`).
  if (sala) return <SalaHomeForYouLazy starter={items} />
  return <AiRecommendations starter={items} />
}

const log = createLogger('home/page')

/**
 * Respaldo si el disparador `handle_new_user` no hubiera creado la fila de
 * `users` (no debería pasar). El nombre es el mismo tipo de nombre generado
 * (`u_` + 6), NUNCA la parte local del email (R4), y se escribe con el cliente
 * admin porque `users` no tiene política de INSERT. Reintenta si el nombre
 * aleatorio chocase; si la fila apareció entretanto, vale.
 */
async function ensureProfile(userId: string): Promise<boolean> {
  const admin = createAdminClient()
  let created = false
  for (let attempt = 0; attempt < 3 && !created; attempt++) {
    const username = generatedUsername()
    const { error } = await admin
      .from('users')
      .insert({ id: userId, username, avatar_initials: initialsFor(username), avatar_color: 'blue' })
    if (!error) { created = true; break }
    if (error.code !== '23505') return false
    const { data } = await admin.from('users').select('id').eq('id', userId).maybeSingle()
    if (data) created = true
  }
  if (!created) return false

  // Saneamiento 1.6: la otra fila que crea el disparador. Sin ella no hay
  // estado de onboarding ni de borrado programado. Sin términos aceptados:
  // /welcome los pide. Si ya existía, no se toca. Que falle no echa a nadie
  // (la fila de `users` ya está), pero se registra.
  const { error: stateError } = await admin
    .from('account_state')
    .upsert({ user_id: userId }, { onConflict: 'user_id', ignoreDuplicates: true })
  if (stateError) log.error('ensureProfile: no se pudo crear account_state', { userId, err: stateError })
  return true
}

/** Columnas de progreso por formato (migración 20261215270001_progress, aplicada). */
/** Tarjetas de «Continúa donde lo dejaste», además del destacado (fase 8.2: antes 8). */
const CONTINUE_ROW_MAX = 12

const PROGRESS_SELECT =
  'progress_season, progress_episode, progress_chapter, progress_volume, progress_page, progress_percent, progress_hours, progress_total'

/** Progreso de la fila, solo de las columnas `progress_*` (saneamiento 6.6). */
function progressOf(row: Record<string, unknown>): ProgressValue | null {
  return progressFromRow(row)
}

export default async function HomePage() {
  const t = await getTranslations('home')
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  // Perfil que falte (respaldo del disparador): nombre generado, no del email.
  const { data: profile } = await supabase
    .from('users').select('id, username').eq('id', user.id).maybeSingle()
  if (!profile && !(await ensureProfile(user.id))) {
    await supabase.auth.signOut()
    redirect('/login')
  }

  const locale = await getLocale()
  const tSettings = await getTranslations('settings')

  // Fetches paralelos: in_progress hero + recientes + lo necesario para "Para
  // ti" SIN llamar a la IA (D-06): las recomendaciones de hoy si ya existen y
  // cuántos títulos con señal tiene la biblioteca.
  const [inProgressResult, recentResult, todayRecs, signalResult, account] = await Promise.all([
    supabase
      .from('user_media')
      .select(`media_id, ${PROGRESS_SELECT}, media(id, title, poster, year, type, synopsis)`)
      .eq('user_id', user.id)
      .eq('status', 'in_progress')
      .order('updated_at', { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase
      .from('user_media')
      .select(`media_id, status, ${PROGRESS_SELECT}, media(id, title, poster, type)`)
      .eq('user_id', user.id)
      .in('status', ['in_progress', 'pending'])
      // Fase 8.2 («Volver»): primero lo que está EN CURSO y lo pendiente solo
      // rellena. `status` es texto y 'in_progress' ordena antes que 'pending'.
      .order('status', { ascending: true })
      .order('updated_at', { ascending: false })
      .limit(CONTINUE_ROW_MAX + 1),
    readTodayAiRecommendations(user.id, locale),
    // Mismo criterio que getLibraryContext: completados o con nota ≥ 7/10 (4★).
    supabase
      .from('user_media')
      .select('media_id', { count: 'exact', head: true })
      .eq('user_id', user.id)
      .or('status.eq.completed,rating10.gte.7'),
    // ROJO-7: borrado programado → aviso arriba, con la salida a Ajustes.
    readAccountState(supabase, user.id),
  ])
  const deletionRequestedAt = account.state?.deletion_requested_at ?? null

  // Una cuenta sin señal suficiente no tiene nada que pedirle a la IA: se le
  // enseña directamente lo popular (E-INICIO-ARRANQUE) en vez de un botón que
  // solo podría devolver eso. Si el recuento falla, se deja el botón.
  const signalCount = signalResult.error ? null : signalResult.count
  const showStarter = !todayRecs && signalCount !== null && signalCount < MIN_LIBRARY_ITEMS

  // Nada en curso, pendiente, terminado ni con buena nota: cuenta por estrenar.
  // Si una lectura falla, no se afirma.
  const emptyLibrary = !recentResult.error && (recentResult.data ?? []).length === 0 && signalCount === 0

  // El progreso vive en las columnas `progress_*` (saneamiento 5.4 y 6.6).
  const inProgressRaw = inProgressResult.data as (Omit<HeroItem, 'progress'> & Record<string, unknown>) | null
  const inProgressRow: HeroItem | null = inProgressRaw
    ? { ...inProgressRaw, progress: progressOf(inProgressRaw) }
    : null
  const heroMediaId = inProgressRow?.media_id
  const inProgress = inProgressRow ? await localizeHeroSynopsis(inProgressRow, locale) : null

  type RecentRow = {
    media_id: string
    status: 'in_progress' | 'pending'
    media: { id: string; title: string; poster: string | null; type: string } | null
  }

  const filteredRecent = ((recentResult.data ?? []) as unknown as RecentRow[])
    .filter((item) => item.media_id !== heroMediaId)
    .slice(0, CONTINUE_ROW_MAX)
    .map((item) => ({
      mediaId: item.media_id,
      title: item.media?.title ?? '',
      poster: item.media?.poster ?? null,
      type: item.media?.type ?? '',
      status: item.status,
      progress: progressOf(item as unknown as Record<string, unknown>),
    }))

  // ROJO-7: aviso de borrado programado, arriba de todo.
  const deletionMessage = deletionRequestedAt
    ? tSettings('deletionPending', {
        date: new Intl.DateTimeFormat(locale === 'en' ? 'en-GB' : 'es-ES', {
          day: 'numeric', month: 'long', year: 'numeric',
        }).format(purgeDate(deletionRequestedAt)),
      })
    : null
  const deletionNotice = deletionMessage ? (
    <div
      role="status"
      className="flex flex-wrap items-center justify-between gap-3 rounded-bento border-2 border-accent-danger/50 bg-surface-default px-5 py-4"
    >
      <p className="font-body text-sm text-text-primary">
        {deletionMessage}
      </p>
      <Link
        href="/settings"
        className="inline-flex min-h-[44px] items-center font-body text-sm font-bold text-accent-pink underline-offset-4 hover:underline"
      >
        {tSettings('cancelDeletion')}
      </Link>
    </div>
  ) : null

  const forYou = showStarter ? (
    <Suspense fallback={<AiRecommendations pending />}>
      <StarterForYou locale={locale} />
    </Suspense>
  ) : (
    <AiRecommendations initial={todayRecs} />
  )

  // Fase 8.5 I1, I2a e I2b: Inicio en «Sala» (bandera SALA_INICIO: 0, prueba o 1).
  // Con ella, el `h1`, el aviso de borrado, el hero teñido con el color de la
  // obra, las filas de obras (`SalaWorkList`/`SalaWorkCard`), «Esta noche»,
  // «Para ti» y la actividad de amigos, en una columna más ancha (6xl). Usa
  // los mismos datos que la página de hoy.
  if (await salaInicioEnabled()) {
    const salaForYou = showStarter ? (
      <Suspense fallback={<SalaHomeForYouLazy pending />}>
        <StarterForYou locale={locale} sala />
      </Suspense>
    ) : (
      <SalaHomeForYouLazy initial={todayRecs} />
    )
    return (
      <main data-sala-home="" className="page-grid [&>*]:max-w-6xl py-6 md:py-8 space-y-8 md:space-y-10">
        <SalaHomeTitleLazy />
        {deletionMessage ? <SalaHomeDeletionLazy message={deletionMessage} cta={tSettings('cancelDeletion')} /> : null}
        {emptyLibrary ? <SalaHomeStartLazy /> : null}
        <SalaHomeHeroLazy item={inProgress} />
        <SalaHomeContinueLazy title={t('continueWatching')} items={filteredRecent} />
        {/* «Esta noche» elige entre lo pendiente: sin biblioteca no tiene de qué. */}
        {emptyLibrary ? null : (
          <Suspense fallback={<SalaHomeTonightSkeletonLazy />}>
            <TonightOnMyPlatforms userId={user.id} locale={locale} sala />
          </Suspense>
        )}
        {salaForYou}
        <Suspense fallback={<SalaHomeActivitySkeletonLazy />}>
          <FriendsActivity userId={user.id} locale={locale} scale={readRatingScale(user)} sala />
        </Suspense>
        <SalaHomeCircleLazy />
        <SalaHomeNewsLazy />
      </main>
    )
  }

  return (
    <main className="page-grid [&>*]:max-w-4xl py-6 md:py-8 space-y-8 md:space-y-10">
      {deletionNotice}
      <HeroSection item={inProgress} />

      {/* F-27 (PRO-5): cada tarjeta con su progreso y «1 toque» para avanzar. */}
      <ContinueRow title={t('continueWatching')} items={filteredRecent} />

      {/* Orden tras retirar el hero vacío: primero lo propio (lo que sigues, lo
          que la IA te elige por match), después lo social y por último las
          novedades generales. Antes, una cuenta sin título en curso abría con
          la tarjeta vacía de "Popular entre tus amigos". */}
      {/* F-25 (PRO-6): «¿qué veo esta noche?» con los pendientes que están
          en las plataformas del usuario. En streaming: consulta a TMDB. */}
      <Suspense fallback={<TonightSkeleton />}>
        <TonightOnMyPlatforms userId={user.id} locale={locale} />
      </Suspense>

      {forYou}
      {/* F-25 (PRO-7): lo que hacen los amigos, antes de lo popular entre ellos. */}
      <Suspense fallback={<FriendsActivitySkeleton />}>
        <FriendsActivity userId={user.id} locale={locale} scale={readRatingScale(user)} />
      </Suspense>
      <PopularInCircle />
      <GenreNews />
    </main>
  )
}
