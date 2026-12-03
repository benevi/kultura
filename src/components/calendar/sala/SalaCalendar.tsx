// ============================================================
// KULTURA — /calendar en «Sala» (fase 8.5 Cal1, bandera SALA_CALENDARIO)
//
// De servidor y sin JS propio, como la página de hoy. Cambian el orden y la
// forma; los datos y los estados son los mismos:
// - Orden (Q2 b): «Últimos 7 días» arriba, plegado en un `<details>` nativo
//   con el número en el resumen (quien llega del correo busca «¿salió ya?» y
//   no empuja la agenda); después «Próximos días» y «Más adelante» (K7).
// - Encabezados: `h1` de sección, `h2` de dato (ya no más pequeño que el
//   día, K13) y `h3` de día en `<time>`, con «Hoy» y «Mañana» en un bloque de
//   tinta y la fecha entera al lado.
// - Estados: error y «no hemos podido consultar nada» con `SalaBlockState`
//   y «Reintentar» (recarga completa, `<a>`); vacíos con `SalaBlockState`
//   neutro; parcial con `SalaNotice` de aviso y solo recortado con uno de
//   información. Sin `role="status"`: llega pintado del servidor.
// - Fuentes en 14 px con TMDB y RAWG enlazados (K21).
// - Cada evento, una `SalaWorkCard` en fila (Cal2, `SalaCalendarEvent`): la
//   tarjeta es el enlace, el título con su `lang` y el original debajo, y la
//   hora en la zona del navegador (lo único con JS: `CalendarLocalTime`).
// - El filtro (Cal3, `SalaCalendarFilter`): solo los formatos con fechas, en
//   plural, en líneas y con el elegido marcado.
// - Avisos por separado (Cal4): el parcial con «Reintentar» y el recortado
//   diciendo qué se mira y qué queda fuera (K16), con la biblioteca.
// - La promo del correo en el panel de «Sala» (`SalaCalendarEmailPromo`);
//   no sale con un filtro sin fechas (la salida es quitar el filtro).
// - «Visto» / «Leído» con «Deshacer» en las filas «En curso» de hoy y de la
//   última semana (Cal5, `CalendarMarkSeen`, lo único de cliente con la hora).
// Una sola columna también en escritorio.
// ============================================================

import { getTranslations } from 'next-intl/server'
import { Link } from '@/i18n/navigation'
import { SalaChromeAssets } from '@/components/layout/sala/SalaChromeAssets'
import { SalaBlockState } from '@/components/sala/SalaBlockState'
import { SalaNotice } from '@/components/sala/SalaNotice'
import { SalaLink } from '@/components/sala/SalaLink'
import { salaButtonClasses } from '@/components/sala/sala-button-classes'
import { CLASES as LINK_CLASSES, TEXTO_SUELTO } from '@/components/sala/sala-link-classes'
import type { FilterType } from '@/components/calendar/CalendarParts'
import { dayParts, eventTitle, laterHeading, sectionize, type CalendarSections, type CalendarT } from '@/lib/calendar/format'
import { CALENDAR_DAYS_AHEAD, type CalendarEvent, type CalendarResult } from '@/lib/calendar/types'
import type { EmailPromo } from '@/lib/email/preferences'
import { SalaCalendarEvent } from './SalaCalendarEvent'
import { CalendarZoneNote } from './CalendarLocalTime'
import { SalaCalendarFilter, calendarFilterFormats } from './SalaCalendarFilter'
import { SalaCalendarEmailPromo } from './SalaCalendarEmailPromo'
import { CalendarMarkSeen } from './CalendarMarkSeen'
import { SalaToastProvider } from '@/components/sala/SalaToast'
import { alreadyThere, markedProgress, ownFields, skippedFrom, type MarkTarget } from '@/lib/calendar/mark-seen'
import type { ProgressValue } from '@/lib/library/progress'

export interface SalaCalendarProps {
  locale: 'es' | 'en'
  /** `null`: no se ha podido leer la biblioteca (error total). */
  calendar: CalendarResult | null
  sections: CalendarSections
  filter: FilterType | null
  /** Ningún título consultado (Cal0a). */
  failedAll: boolean
  retryHref: string
  emailPromo: EmailPromo
  /** Cal5: por id de evento, lo que marcaría «Visto» / «Leído». */
  marks?: Map<string, MarkTarget>
  /** Cal5: el progreso guardado de esos títulos. */
  saved?: Map<string, ProgressValue | null>
}

const TMDB_URL = 'https://www.themoviedb.org/'
const RAWG_URL = 'https://rawg.io/'

export async function SalaCalendar({
  locale,
  calendar,
  sections,
  filter,
  failedAll,
  retryHref,
  emailPromo,
  marks = new Map(),
  saved = new Map(),
}: SalaCalendarProps) {
  const [t, tType, tFormat, tMedia, tProgress, tLibrary] = await Promise.all([
    getTranslations('calendar'),
    getTranslations('discoverFilters.typeBadge'),
    getTranslations('filters'),
    getTranslations('media_detail'),
    getTranslations('progress'),
    getTranslations('library'),
  ])
  const tc = t as unknown as CalendarT
  const tt = tType as unknown as CalendarT
  const hasAny = sections.upcoming.length + sections.later.length + sections.recent.length > 0
  const ok = calendar !== null && calendar.candidates > 0 && !failedAll
  const partial = ok && calendar.failed > 0
  const truncated = ok && calendar.checked < calendar.candidates
  /** Cal5: el botón de la fila, si lo lleva y el progreso guardado no llega ya ahí. */
  const markFor = (e: CalendarEvent) => {
    const target = marks.get(e.id)
    if (!target) return undefined
    const before = saved.get(target.mediaId) ?? null
    if (alreadyThere(target, before)) return undefined
    const title = eventTitle(e, tc)
    // Lo que se marca, sin el estado del evento («ya disponible») ni el nombre del episodio.
    const unit = (p: ProgressValue) =>
      // Una serie guardada sin temporada se dice sin ella (no se inventa la 1).
      target.mediaType === 'tv' && typeof p.season === 'number'
        ? tc('episodeSeason', { season: p.season, episode: p.episode ?? 0 })
        : target.mediaType !== 'manga'
          ? tc('episodeOnly', { episode: p.episode ?? 0 })
          : tc('chapterNext', { chapter: p.chapter ?? 0 })
    const what = unit(target.patch)
    // Cal5b: si salta episodios o capítulos, el aviso dice por dónde ibas.
    const skipped = skippedFrom(target, before)
    const read = target.verb === 'read'
    return (
      <CalendarMarkSeen
        mediaId={target.mediaId}
        marked={markedProgress(target, before)}
        before={ownFields(target.mediaType, before)}
        labels={{
          label: read ? t('markRead') : t('markSeen'),
          context: `${title}, ${what}`,
          done: skipped ? t('markDoneSkipped', { title, what, before: unit(skipped) }) : t('markDone', { title, what }),
          undone: t('markUndone', { title }),
          failed: tProgress('failed', { title }),
          undo: tLibrary('undo'),
        }}
      />
    )
  }
  const items = (events: CalendarEvent[], day: string | null) =>
    events.map((e) => (
      <li key={e.id} className="min-w-0">
        <SalaCalendarEvent event={e} day={day} t={tc} tType={tt} locale={locale} action={markFor(e)} />
      </li>
    ))
  const recentCount = sections.recent.reduce((n, g) => n + g.events.length, 0)
  // Los formatos con algo a la vista (los mismos cortes que la página: sin lo
  // de hace más de una semana), sin el filtro aplicado.
  const all = ok ? sectionize(calendar.events, calendar.today) : null
  // Con un filtro sin fechas, una sola salida: quitar el filtro (sin promo ni otra biblioteca).
  const filteredEmpty = ok && filter !== null && !hasAny
  const formats = all
    ? calendarFilterFormats(
        [...all.recent, ...all.upcoming, ...all.later].flatMap((g) => g.events.map((e) => e.type)),
        filter,
      )
    : []
  const hasTimes = [...sections.recent, ...sections.upcoming].some((g) => g.events.some((e) => e.at))

  return (
    // `id="main"`: el destino del enlace de salto ya en el HTML (con streaming, el
    // `<main>` del esqueleto se sustituye y `SkipLink` no vuelve a marcarlo).
    <main id="main" data-sala-calendar="" className="page-grid [&>*]:max-w-3xl py-6 md:py-8 font-sala-text text-sala-ink">
      <SalaChromeAssets />
      {/* Cal5: los avisos de «Visto» / «Leído» con su «Deshacer». */}
      <SalaToastProvider
        labels={{ region: tMedia('salaToastRegion'), dismiss: tMedia('salaToastDismiss'), hint: tMedia('salaToastHint') }}
      >
        <header className="mb-6">
          <h1 className="sala-type-heading [overflow-wrap:anywhere]">{t('title')}</h1>
          <p className="mt-3 max-w-prose text-sala-ink-secondary sala-type-text">{t('intro')}</p>
          {/* Fuera de la zona de Madrid y con horas: una vez para toda la página (también «Últimos 7 días»). */}
          {hasTimes ? <CalendarZoneNote template={t('localZoneNote', { zone: '{zone}' })} locale={locale} /> : null}
        </header>

        {ok ? (
          <SalaCalendarFilter
            formats={formats}
            filter={filter}
            label={t('filterLabel')}
            allLabel={t('filterAll')}
            tFormat={tFormat as unknown as CalendarT}
          />
        ) : null}

        {partial || truncated ? (
          <div className="mb-8 flex flex-col gap-4">
            {partial ? (
              <SalaNotice
                tone="warning"
                live="off"
                action={
                  // Recarga completa, como el «Reintentar» de hoy (el foco empieza de cero).
                  <a href={retryHref} className={LINK_CLASSES.standalone}>
                    <span className={TEXTO_SUELTO}>{t('retry')}</span>
                  </a>
                }
              >
                <p>{t('partial', { failed: calendar.failed })}</p>
              </SalaNotice>
            ) : null}
            {truncated ? (
              // Qué se mira y qué puede quedar fuera (K16), con la biblioteca.
              <SalaNotice
                tone="info"
                live="off"
                action={
                  filteredEmpty ? undefined : (
                    <SalaLink variant="standalone" href="/library">
                      {t('libraryCta')}
                    </SalaLink>
                  )
                }
              >
                <p>{t('truncatedChecked', { checked: calendar.checked, candidates: calendar.candidates })}</p>
              </SalaNotice>
            ) : null}
          </div>
        ) : null}

        {!calendar || failedAll ? (
          <SalaBlockState
            tone="error"
            title={!calendar ? t('loadErrorTitle') : t('failedAllTitle')}
            description={t('retryLater')}
            action={
              <a href={retryHref} className={salaButtonClasses('primary')}>
                {t('retry')}
              </a>
            }
          />
        ) : calendar.candidates === 0 ? (
          <SalaBlockState
            title={t('emptyLibraryTitle')}
            description={t('emptyLibraryBody')}
            action={
              <Link href="/discover" className={salaButtonClasses('primary')}>
                {t('emptyLibraryCta')}
              </Link>
            }
          />
        ) : !hasAny ? (
          <SalaBlockState
            title={t('emptyTitle')}
            description={
              filter
                ? t('emptyFilterType', { type: filter, days: CALENDAR_DAYS_AHEAD })
                : calendar.failed > 0
                  ? t('emptyBodyPartial', { days: CALENDAR_DAYS_AHEAD })
                  : t('emptyBody', { days: CALENDAR_DAYS_AHEAD })
            }
            action={
              filter ? (
                // Con un formato elegido y nada de él: la salida es quitar el filtro.
                <Link href="/calendar" className={salaButtonClasses('primary')}>
                  {t('filterShowAll')}
                </Link>
              ) : (
                <Link href="/library" className={salaButtonClasses('primary')}>
                  {t('libraryCta')}
                </Link>
              )
            }
            secondary={
              filter ? (
                <SalaLink variant="standalone" href="/library">
                  {t('libraryCta')}
                </SalaLink>
              ) : undefined
            }
          />
        ) : (
          <div className="mt-4 flex flex-col gap-14 md:gap-16">
            {sections.recent.length > 0 ? (
              <section aria-labelledby="calendar-recent" data-sala-calendar-section="recent" className="flex flex-col gap-1">
                <h2 id="calendar-recent" className="sala-type-data">
                  {t('recentTitle')}
                </h2>
                {/* Plegado: el resumen es un botón nativo (sin JS) y dice cuántas fechas hay. */}
                <details className="group">
                  <summary className="inline-flex min-h-sala-target cursor-pointer list-none items-center gap-2 text-sala-ink sala-type-label sala-focused:sala-focus [&::-webkit-details-marker]:hidden">
                    <Chevron />
                    <span className="underline decoration-2 underline-offset-4 group-open:hidden">
                      {t('recentShow', { count: recentCount })}
                    </span>
                    <span className="hidden underline decoration-2 underline-offset-4 group-open:inline">{t('recentHide')}</span>
                  </summary>
                  <div className="mt-6 flex flex-col gap-10">
                    {sections.recent.map((g) => (
                      <DayGroup key={g.day} day={g.day} today={calendar.today} t={tc} locale={locale}>
                        {items(g.events, g.day)}
                      </DayGroup>
                    ))}
                  </div>
                </details>
              </section>
            ) : null}

            {sections.upcoming.length > 0 ? (
              <section aria-labelledby="calendar-upcoming" data-sala-calendar-section="upcoming" className="flex flex-col gap-10">
                <h2 id="calendar-upcoming" className="sala-type-data">
                  {t('upcoming')}
                </h2>
                {sections.upcoming.map((g) => (
                  <DayGroup key={g.day} day={g.day} today={calendar.today} t={tc} locale={locale}>
                    {items(g.events, g.day)}
                  </DayGroup>
                ))}
              </section>
            ) : null}

            {sections.later.length > 0 ? (
              <section aria-labelledby="calendar-later" data-sala-calendar-section="later" className="flex flex-col gap-10">
                <h2 id="calendar-later" className="sala-type-data">
                  {t('later')}
                </h2>
                {sections.later.map((g) => (
                  <div key={g.heading.id} className="flex flex-col gap-3">
                    <h3 className="sala-type-label first-letter:uppercase">{laterHeading(g.heading, tc, locale)}</h3>
                    <EventList>{items(g.events, null)}</EventList>
                  </div>
                ))}
              </section>
            ) : null}
          </div>
        )}

        {emailPromo !== 'hidden' && !filteredEmpty ? <SalaCalendarEmailPromo promo={emailPromo} t={tc} /> : null}

        {calendar && calendar.candidates > 0 ? (
          <p data-sala-calendar-sources="" className="mt-10 max-w-prose text-sala-ink-secondary sala-type-small">
            {t.rich('sourceLinked', {
              tmdb: (chunks) => <SalaLink href={TMDB_URL}>{chunks}</SalaLink>,
              rawg: (chunks) => <SalaLink href={RAWG_URL}>{chunks}</SalaLink>,
            })}
          </p>
        ) : null}
      </SalaToastProvider>
    </main>
  )
}

/** Un día: «Hoy» y «Mañana» en un bloque de tinta con la fecha entera al lado; los demás, la fecha. */
function DayGroup({
  day,
  today,
  t,
  locale,
  children,
}: {
  day: string
  today: string
  t: CalendarT
  locale: string
  children: React.ReactNode
}) {
  return (
    <div className="flex flex-col gap-3">
      <CalendarDayHeading day={day} today={today} t={t} locale={locale} />
      <EventList>{children}</EventList>
    </div>
  )
}

/**
 * Lista de eventos: sin panel por fila, con aire entre ellas. `role="list"`:
 * con `list-style: none` Safari deja de anunciarla como lista. No es
 * `SalaWorkList`: llega pintada del servidor y no hay carga que anunciar.
 */
function EventList({ children }: { children: React.ReactNode }) {
  return (
    <ul role="list" className="flex list-none flex-col gap-4">
      {children}
    </ul>
  )
}

function CalendarDayHeading({ day, today, t, locale }: { day: string; today: string; t: CalendarT; locale: string }) {
  const { relative, date } = dayParts(day, today, t, locale)
  const soon = day >= today && relative !== null
  return (
    <h3 data-sala-calendar-day={soon ? 'soon' : undefined} className="sala-type-label">
      <time dateTime={day} className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        {relative ? (
          <span
            className={
              soon
                ? 'bg-sala-ink px-2 py-0.5 text-sala-background forced-colors:border forced-colors:border-[CanvasText]'
                : undefined
            }
          >
            {relative}
          </span>
        ) : null}
        {relative ? <span className="sr-only">, </span> : null}
        <span className="first-letter:uppercase">{date}</span>
      </time>
    </h3>
  )
}

/** Flecha del plegable: apunta a la derecha cerrado y abajo abierto. */
function Chevron() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 12 12"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="square"
      className="h-3 w-3 shrink-0 transition-transform duration-sala-fast ease-sala group-open:rotate-90 motion-reduce:transition-none"
    >
      <path d="M4 2l4 4-4 4" />
    </svg>
  )
}
