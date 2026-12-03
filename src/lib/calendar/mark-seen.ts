// ============================================================
// KULTURA — «Visto» / «Leído» desde el calendario (fase 8.5 Cal5, [Q5])
//
// Qué filas lo llevan: las de un título «En curso» con un episodio o un
// capítulo con número que ya ha salido (hoy o en los últimos 7 días; con
// hora, solo cuando ha pasado la de emisión; sin hora, desde el día). Una
// por título, la del último que ha salido: marcar el de ayer después del de
// hoy haría retroceder el progreso. Si el progreso guardado ya llega ahí, no
// se ofrece.
//
// Marcar guarda el progreso con el POST de siempre (`/api/library`, solo lo
// que llega): `{season, episode}` en series, `episode` en anime y `chapter`
// en manga, con el resto de lo guardado (total, volumen). Deshacer vuelve a
// guardar lo de antes (o nada). Si marcar salta episodios o capítulos,
// `skippedFrom` da lo de antes para decirlo en el aviso (Cal5b). El estado
// va como «En curso», el de la fila al pintar la página: si se cambió en otra pestaña entretanto, marcar lo
// devuelve a «En curso» (se acepta: la fila solo sale para lo que sigues).
// Puro salvo `readMarkProgress`.
// ============================================================

import type { SupabaseClient } from '@supabase/supabase-js'
import { PROGRESS_LIMITS, progressFieldsFor, progressFromRow, type ProgressValue } from '@/lib/library/progress'
import { addDays, dateInZone, timeInZone, type CalendarEvent } from './types'

export type MarkVerb = 'seen' | 'read'

export interface MarkTarget {
  mediaId: string
  mediaType: 'tv' | 'anime' | 'manga'
  verb: MarkVerb
  /** Lo que se guarda (solo los campos del evento). */
  patch: ProgressValue
}

/**
 * ¿Ha salido ya a `now`? Con el instante (`at`), se compara con él; con solo
 * la hora de Madrid (calendarios guardados antes de Cal2), con la de Madrid;
 * sin hora, vale el día.
 */
export function aired(e: CalendarEvent, now: Date): boolean {
  if (e.at) {
    const t = Date.parse(e.at)
    if (Number.isFinite(t)) return t <= now.getTime()
  }
  if (e.time && e.date) {
    const day = dateInZone(now)
    if (e.date !== day) return e.date < day
    return e.time <= timeInZone(now)
  }
  return true
}

/**
 * Lo que el evento marcaría, o `null` si la fila no lleva el botón. Sin
 * `now` no se mira la hora (solo el día).
 */
export function markTarget(e: CalendarEvent, today: string, now?: Date): MarkTarget | null {
  if (e.status !== 'in_progress' || e.precision !== 'day' || e.date === null) return null
  if (e.date > today || e.date < addDays(today, -7)) return null
  if (now && !aired(e, now)) return null
  const episodeOk = (n: unknown): n is number => typeof n === 'number' && Number.isInteger(n) && n >= PROGRESS_LIMITS.episode.min
  if (e.type === 'tv' && (e.kind === 'episode' || e.kind === 'season_premiere')) {
    if (!episodeOk(e.episode) || typeof e.season !== 'number' || e.season < 0) return null
    return { mediaId: e.mediaId, mediaType: 'tv', verb: 'seen', patch: { season: e.season, episode: e.episode } }
  }
  if (e.type === 'anime' && e.kind === 'episode') {
    if (!episodeOk(e.episode)) return null
    return { mediaId: e.mediaId, mediaType: 'anime', verb: 'seen', patch: { episode: e.episode } }
  }
  if (e.type === 'manga' && e.kind === 'chapter') {
    const n = Number(e.chapter)
    const lim = PROGRESS_LIMITS.chapter
    if (!e.chapter || !Number.isFinite(n) || n < lim.min || n > lim.max) return null
    return { mediaId: e.mediaId, mediaType: 'manga', verb: 'read', patch: { chapter: Math.round(n * 10) / 10 } }
  }
  return null
}

/** Orden de lo marcado: temporada y episodio, episodio o capítulo. */
function rank(type: MarkTarget['mediaType'], p: ProgressValue): [number, number] | null {
  if (type === 'manga') return typeof p.chapter === 'number' ? [0, p.chapter] : null
  if (typeof p.episode !== 'number') return null
  return type === 'tv' ? [p.season ?? 1, p.episode] : [0, p.episode]
}

function atOrAfter(a: [number, number], b: [number, number]): boolean {
  return a[0] > b[0] || (a[0] === b[0] && a[1] >= b[1])
}

/** ¿Lo guardado ya llega a lo que marcaría? */
export function alreadyThere(target: MarkTarget, saved: ProgressValue | null): boolean {
  if (!saved) return false
  const have = rank(target.mediaType, saved)
  const want = rank(target.mediaType, target.patch)
  return have !== null && want !== null && atOrAfter(have, want)
}

/**
 * Si marcar salta algo (no es el siguiente de lo guardado), lo guardado; si
 * no, `null`. No salta: el episodio o capítulo siguiente (también un medio
 * capítulo), ni el estreno (E1) de la temporada siguiente; sí salta una
 * temporada entera. Lo guardado en 0 no es haber empezado: sin aviso.
 * Los capítulos se comparan en décimas (7,3 → 8,3 no salta).
 */
export function skippedFrom(target: MarkTarget, saved: ProgressValue | null): ProgressValue | null {
  if (!saved) return null
  const have = rank(target.mediaType, saved)
  const want = rank(target.mediaType, target.patch)
  if (!have || !want || have[1] <= 0 || atOrAfter(have, want)) return null
  const tenths = (n: number) => Math.round(n * 10)
  const skips = have[0] === want[0] ? tenths(want[1]) - tenths(have[1]) > 10 : want[0] - have[0] > 1 || want[1] > 1
  return skips ? saved : null
}

/**
 * Lo guardado, solo con los campos de su formato (y el total): el POST
 * rechaza un campo de otro formato, como la temporada vieja de un anime.
 * `null` si no queda nada.
 */
export function ownFields(mediaType: MarkTarget['mediaType'], saved: ProgressValue | null): ProgressValue | null {
  if (!saved) return null
  const out: ProgressValue = {}
  for (const f of [...progressFieldsFor(mediaType), 'total' as const]) {
    const n = saved[f]
    if (typeof n === 'number') out[f] = n
  }
  return Object.keys(out).length > 0 ? out : null
}

/**
 * El progreso que se guarda al marcar: lo de antes con los campos del evento
 * encima. En series el total es el de la temporada: si cambia, no se copia.
 */
export function markedProgress(target: MarkTarget, saved: ProgressValue | null): ProgressValue {
  const own = ownFields(target.mediaType, saved)
  const out: ProgressValue = { ...(own ?? {}), ...target.patch }
  if (target.mediaType === 'tv' && own?.season !== target.patch.season) delete out.total
  return out
}

/**
 * Por evento, lo que marcaría: solo el último que ha salido de cada título
 * (por día; el mismo día, el de número mayor).
 */
export function markTargets(events: CalendarEvent[], today: string, now: Date): Map<string, MarkTarget> {
  const best = new Map<string, { event: CalendarEvent; target: MarkTarget }>()
  for (const e of events) {
    const target = markTarget(e, today, now)
    if (!target) continue
    const prev = best.get(e.mediaId)
    const later =
      !prev ||
      e.date! > prev.event.date! ||
      (e.date === prev.event.date && atOrAfter(rank(target.mediaType, target.patch)!, rank(prev.target.mediaType, prev.target.patch)!))
    if (later) best.set(e.mediaId, { event: e, target })
  }
  return new Map([...best.values()].map(({ event, target }) => [event.id, target]))
}

const PROGRESS_COLUMNS = 'media_id, progress_season, progress_episode, progress_chapter, progress_volume, progress_total'

/** El progreso guardado de esos títulos (los que no tienen, `null`). */
export async function readMarkProgress(
  supabase: Pick<SupabaseClient, 'from'>,
  userId: string,
  mediaIds: string[]
): Promise<Map<string, ProgressValue | null>> {
  const out = new Map<string, ProgressValue | null>()
  if (mediaIds.length === 0) return out
  const { data, error } = await supabase.from('user_media').select(PROGRESS_COLUMNS).eq('user_id', userId).in('media_id', mediaIds)
  if (error) throw new Error(`calendar: progreso · ${error.message}`)
  for (const row of (data ?? []) as unknown as Array<Record<string, unknown>>) {
    out.set(String(row.media_id), progressFromRow(row))
  }
  return out
}
