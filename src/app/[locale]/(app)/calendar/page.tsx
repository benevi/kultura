// ============================================================
// KULTURA — /[locale]/calendar (F-28, PRO-12) · Server Component, con sesión
//
// Próximos episodios de lo que sigues ("En curso"), estrenos de lo que tienes
// pendiente (series, anime, películas en cines o digital en tu región),
// lanzamientos de juegos y capítulos o estrenos de manga. Los datos vienen de
// src/lib/calendar (caché por persona de 1 h y de 6 h por título).
// Sin JavaScript propio: el filtro por formato son enlaces (?type=).
// ============================================================

import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { after } from 'next/server'
import { getTranslations } from 'next-intl/server'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { Link } from '@/i18n/navigation'
import { PageHeading } from '@/components/layout/PageHeading'
import { IconCalendar } from '@/components/icons'
import { KButton } from '@/components/ui/KButton'
import { cn } from '@/lib/utils/index'
import { isDemoUser } from '@/lib/demo'
import { createLogger } from '@/lib/logger'
import { getUserCalendar } from '@/lib/calendar/data'
import { dayHeading, describeEvent, eventTitle, laterHeading, sectionize, type CalendarT } from '@/lib/calendar/format'
import { CALENDAR_DAYS_AHEAD, type CalendarResult } from '@/lib/calendar/types'
import { weeklyEmailAllowedFor, weeklyEmailConfig } from '@/lib/email/config'
import { emailPromoFor, emailPromoNeedsEvent, readLastConsentEvent, readWeeklyEmailPreference } from '@/lib/email/preferences'
import { markWeeklyReturn, weeklyPeriodFromCampaign } from '@/lib/email/digest'
import { salaCalendarioEnabled } from '@/lib/flags/sala'
import {
  CalendarEmailPromo,
  CalendarFilterNav,
  EventRow,
  FILTER_TYPES,
  FOCUS,
  type FilterType,
} from '@/components/calendar/CalendarParts'
import { SalaCalendar } from '@/components/calendar/sala/SalaCalendar'
import { markTargets, readMarkProgress, type MarkTarget } from '@/lib/calendar/mark-seen'
import type { ProgressValue } from '@/lib/library/progress'

const log = createLogger('calendar/page')

interface Props {
  params: Promise<{ locale: string }>
  searchParams: Promise<Record<string, string | string[] | undefined>>
}

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('calendar')
  return { title: t('title') }
}

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value
}

export default async function CalendarPage({ params, searchParams }: Props) {
  const { locale: rawLocale } = await params
  const locale = rawLocale === 'en' ? 'en' : 'es'
  const query = await searchParams
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect(`/${locale}/login?next=${encodeURIComponent(`/${locale}/calendar`)}`)

  // Vuelta desde el correo semanal (medición propia, sin píxel): una vez por semana.
  const period = weeklyPeriodFromCampaign(first(query.utm_source), first(query.utm_campaign))
  if (period && !isDemoUser(user)) {
    after(() => markWeeklyReturn(createAdminClient(), user.id, period))
  }

  const rawType = first(query.type)
  const filter: FilterType | null = FILTER_TYPES.includes(rawType as FilterType) ? (rawType as FilterType) : null

  const config = weeklyEmailConfig()
  const [t, tType, calendar, emailPref, sala] = await Promise.all([
    getTranslations('calendar'),
    getTranslations('discoverFilters.typeBadge'),
    getUserCalendar(supabase, user.id, locale).catch((err): CalendarResult | null => {
      log.error('No se pudo cargar el calendario', { err })
      return null
    }),
    !isDemoUser(user) && weeklyEmailAllowedFor(config, user)
      ? readWeeklyEmailPreference(supabase, user.id)
      : Promise.resolve(null),
    salaCalendarioEnabled(),
  ])
  const tc = t as unknown as CalendarT

  const events = (calendar?.events ?? []).filter((e) => !filter || e.type === filter)
  const sections = calendar ? sectionize(events, calendar.today) : { upcoming: [], later: [], recent: [] }
  const hasAny = sections.upcoming.length + sections.later.length + sections.recent.length > 0
  // Fase 8.5 Cal0a: no se ha podido consultar ningún título (proveedores caídos o
  // el tope de tiempo): no es «nada a la vista», es un fallo y se dice.
  const failedAll =
    calendar !== null && calendar.failed > 0 && calendar.failed >= calendar.checked && calendar.events.length === 0
  // Recarga completa (no navegación de cliente): la página vuelve a pedirse y el
  // foco empieza de cero, en vez de quedarse en `body` si el enlace desaparece.
  const retryHref = `/${locale}/calendar${filter ? `?type=${filter}` : ''}`
  // Fase 8.5 Cal0c: a quien se dio de baja no se le insiste; con un alta
  // pendiente, «Revisa tu correo». Ni en error ni con la biblioteca vacía (no
  // habría nada que mandar). El registro solo se lee si cambia la respuesta.
  const promoPlace = calendar !== null && calendar.candidates > 0 && !failedAll
  const lastConsent =
    promoPlace && emailPromoNeedsEvent(emailPref) ? await readLastConsentEvent(supabase, user.id) : null
  const emailPromo = promoPlace ? emailPromoFor(emailPref, lastConsent) : 'hidden'

  // Fase 8.5 Cal1: con `SALA_CALENDARIO` encendida, el Calendario en «Sala».
  // Los mismos datos y los mismos estados; cambian el orden y la forma.
  if (sala) {
    // Cal5: «Visto» / «Leído» en las filas «En curso» de hoy y de la última
    // semana, ya emitidos a esta hora. Si no se puede leer el progreso, sin
    // botones (el resto sigue).
    const marks: Map<string, MarkTarget> = calendar ? markTargets(events, calendar.today, new Date()) : new Map()
    const saved: Map<string, ProgressValue | null> | null =
      marks.size > 0
        ? await readMarkProgress(supabase, user.id, [...new Set([...marks.values()].map((m) => m.mediaId))]).catch(
            (err) => {
              log.error('No se pudo leer el progreso del calendario', { err })
              return null
            }
          )
        : new Map()
    return (
      <SalaCalendar
        locale={locale}
        calendar={calendar}
        sections={sections}
        filter={filter}
        failedAll={failedAll}
        retryHref={retryHref}
        emailPromo={emailPromo}
        marks={saved ? marks : new Map()}
        saved={saved ?? new Map()}
      />
    )
  }

  return (
    <main className="page-grid [&>*]:max-w-3xl py-8">
      <PageHeading icon={IconCalendar}>{t('title')}</PageHeading>
      <p className="-mt-4 mb-6 text-sm text-text-secondary max-w-prose">{t('intro')}</p>

      {calendar && calendar.candidates > 0 && !failedAll ? <CalendarFilterNav filter={filter} t={tc} tType={tType as unknown as CalendarT} /> : null}

      {/* Sin `role="status"`: llega pintado del servidor y no se anunciaría. */}
      {calendar && !failedAll && (calendar.failed > 0 || calendar.checked < calendar.candidates) ? (
        <div className="mb-6 flex flex-col items-start gap-2 rounded-bento bg-surface-default px-5 py-4 text-sm text-text-secondary">
          {calendar.failed > 0 ? <p>{t('partial', { failed: calendar.failed })}</p> : null}
          {calendar.checked < calendar.candidates ? (
            <p>{t('truncated', { checked: calendar.checked, candidates: calendar.candidates })}</p>
          ) : null}
          {calendar.failed > 0 ? (
            <a href={retryHref} className={cn('inline-flex items-center min-h-11 font-semibold text-text-primary underline underline-offset-4 rounded-lg', FOCUS)}>
              {t('retry')}
            </a>
          ) : null}
        </div>
      ) : null}

      {!calendar ? (
        <ErrorState title={t('loadErrorTitle')} body={t('retryLater')} cta={t('retry')} href={retryHref} />
      ) : failedAll ? (
        <ErrorState title={t('failedAllTitle')} body={t('retryLater')} cta={t('retry')} href={retryHref} />
      ) : calendar.candidates === 0 ? (
        <EmptyState title={t('emptyLibraryTitle')} body={t('emptyLibraryBody')} cta={t('emptyLibraryCta')} href="/discover" />
      ) : !hasAny ? (
        <EmptyState
          title={t('emptyTitle')}
          body={
            filter
              ? t('emptyFilter', { days: CALENDAR_DAYS_AHEAD })
              : calendar.failed > 0
                ? t('emptyBodyPartial', { days: CALENDAR_DAYS_AHEAD })
                : t('emptyBody', { days: CALENDAR_DAYS_AHEAD })
          }
          cta={t('libraryCta')}
          href="/library"
        />
      ) : (
        <div className="flex flex-col gap-10">
          {sections.upcoming.length > 0 ? (
            <Section id="calendar-upcoming" title={t('upcoming')}>
              {sections.upcoming.map((g) => (
                <DayGroup key={g.day} heading={dayHeading(g.day, calendar.today, tc, locale)} dateTime={g.day}>
                  {g.events.map((e) => (
                    <EventRow key={e.id} event={e} title={eventTitle(e, tc)} what={describeEvent(e, tc, locale)} typeLabel={tType(e.type)} />
                  ))}
                </DayGroup>
              ))}
            </Section>
          ) : null}

          {sections.recent.length > 0 ? (
            <Section id="calendar-recent" title={t('recent')}>
              {sections.recent.map((g) => (
                <DayGroup key={g.day} heading={dayHeading(g.day, calendar.today, tc, locale)} dateTime={g.day}>
                  {g.events.map((e) => (
                    <EventRow key={e.id} event={e} title={eventTitle(e, tc)} what={describeEvent(e, tc, locale)} typeLabel={tType(e.type)} />
                  ))}
                </DayGroup>
              ))}
            </Section>
          ) : null}

          {sections.later.length > 0 ? (
            <Section id="calendar-later" title={t('later')}>
              {sections.later.map((g) => (
                <DayGroup key={g.heading.id} heading={laterHeading(g.heading, tc, locale)}>
                  {g.events.map((e) => (
                    <EventRow key={e.id} event={e} title={eventTitle(e, tc)} what={describeEvent(e, tc, locale)} typeLabel={tType(e.type)} />
                  ))}
                </DayGroup>
              ))}
            </Section>
          ) : null}
        </div>
      )}

      {emailPromo !== 'hidden' ? <CalendarEmailPromo promo={emailPromo} t={tc} /> : null}

      {calendar && calendar.candidates > 0 ? <p className="mt-8 text-xs text-text-tertiary">{t('source')}</p> : null}
    </main>
  )
}

function Section({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return (
    <section aria-labelledby={id} className="flex flex-col gap-6">
      <h2 id={id} className="text-meta font-extrabold uppercase tracking-wide text-text-tertiary">
        {title}
      </h2>
      {children}
    </section>
  )
}

function DayGroup({ heading, dateTime, children }: { heading: string; dateTime?: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-3">
      <h3 className="font-display text-lg font-bold first-letter:uppercase text-text-primary">
        {dateTime ? <time dateTime={dateTime}>{heading}</time> : heading}
      </h3>
      <ul className="flex flex-col gap-3">{children}</ul>
    </div>
  )
}

/** Fallo (carga entera o ningún título consultado): `h2`, qué hacer y «Reintentar» (recarga completa, sin JS). */
function ErrorState({ title, body, cta, href }: { title: string; body: string; cta: string; href: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 rounded-bento bg-surface-default px-6 py-14 text-center">
      <h2 className="font-display text-xl font-semibold text-text-primary">{title}</h2>
      <p className="max-w-sm text-sm leading-relaxed text-text-secondary">{body}</p>
      <KButton asChild variant="tonal" size="lg" className="mt-2">
        <a href={href}>{cta}</a>
      </KButton>
    </div>
  )
}

function EmptyState({ title, body, cta, href }: { title: string; body: string; cta: string; href: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 rounded-bento bg-surface-default px-6 py-14 text-center">
      <h2 className="font-display text-xl font-semibold text-text-primary">{title}</h2>
      <p className="max-w-sm text-sm leading-relaxed text-text-secondary">{body}</p>
      <KButton asChild size="lg" className="mt-2">
        <Link href={href}>{cta}</Link>
      </KButton>
    </div>
  )
}
