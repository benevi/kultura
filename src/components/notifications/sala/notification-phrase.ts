// ============================================================
// KULTURA — Qué dice cada aviso en «Sala» (fase 8.5 Av2), sin React
// - Persona (el nombre de hoy si se encontró, Q5; si no, el guardado) y
//   verbo en la primera línea; el objeto (obra, lista, grupo) en la segunda,
//   con su enlace si se puede abrir y su `lang` si la escritura lo dice (A16).
// - Un tipo que no se conoce no tiene frase: no se pinta (A21).
// - La hora, en la zona de Madrid y sin «hace…»: el servidor y el navegador
//   escriben lo mismo (A15).
// ============================================================

import type { AppNotification, GroupInviteState } from '@/lib/social/notifications'
import { scriptLang } from '@/lib/media/original-title'
import { CALENDAR_TIME_ZONE } from '@/lib/calendar/types'
import { dateLocale } from '@/lib/utils/date-locale'

export type NotificationVerb = 'recommendedYou' | 'invitedYou' | 'groupInvite' | 'joinedWithInvite'

export interface PhraseText {
  text: string
  /** `ja`, `ko`… si no es el idioma de la página; `null` si no se sabe. */
  lang: string | null
}

export interface NotificationPhrase {
  username: string | null
  verb: NotificationVerb
  object: (PhraseText & { href: string | null }) | null
  message: PhraseText | null
  /** Solo en invitaciones a grupo con su id. */
  invite: {
    invitationId: string
    group: PhraseText | null
    /** Abrir el grupo: solo si quien mira puede (público o ya miembro). */
    groupHref: string | null
    /** ¿Sigue abierta? Leído no es respondido (G0a). */
    pending: boolean
  } | null
  /** Portada pequeña: solo en recomendaciones (Q5). */
  poster: { src: string | null; title: string; format: string | null } | null
}

const str = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v.trim() : null)
const withLang = (text: string | null): PhraseText | null => (text ? { text, lang: scriptLang(text) } : null)

export function notificationPhrase(n: AppNotification, groupInvites?: GroupInviteState): NotificationPhrase | null {
  const p = n.payload
  const username = n.person?.username ?? str(p.fromUsername)
  const base = { username, message: null, invite: null, poster: null }

  switch (n.type) {
    case 'recommendation': {
      const title = str(p.mediaTitle)
      const mediaId = str(p.mediaId)
      const [type, ...rest] = mediaId?.split('_') ?? []
      const href = type && rest.length > 0 && title ? `/media/${type}/${rest.join('_')}` : null
      return {
        ...base,
        verb: 'recommendedYou',
        object: title ? { ...withLang(title)!, href } : null,
        message: withLang(str(p.message)),
        poster: title ? { src: n.poster ?? null, title, format: type ?? null } : null,
      }
    }
    case 'list_invite': {
      const name = str(p.listName)
      const listId = str(p.listId)
      return { ...base, verb: 'invitedYou', object: name ? { ...withLang(name)!, href: listId ? `/lists/${listId}` : null } : null }
    }
    case 'group_invite': {
      const name = str(p.groupName)
      const groupId = str(p.groupId)
      const invitationId = str(p.invitationId)
      const pendingIds = groupInvites?.pendingIds ?? null
      // Un privado no se puede abrir antes de aceptar: sin enlace, no a un 404.
      const readable = !groupInvites || (groupId ? groupInvites.readableGroupIds.includes(groupId) : false)
      const groupHref = groupId && readable ? `/groups/${groupId}` : null
      return {
        ...base,
        verb: 'groupInvite',
        object: name ? { ...withLang(name)!, href: groupHref } : null,
        invite: invitationId
          ? { invitationId, group: withLang(name), groupHref, pending: pendingIds === null || pendingIds.includes(invitationId) }
          : null,
      }
    }
    case 'invite_accepted':
      return { ...base, verb: 'joinedWithInvite', object: null }
    default:
      return null
  }
}

/** Clave del día en Madrid (AAAA-MM-DD). */
function dayIn(date: Date): string {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: CALENDAR_TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(date)
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((x) => x.type === type)?.value ?? ''
  return `${part('year')}-${part('month')}-${part('day')}`
}

export interface NotificationTime {
  /** Lo que se ve: la hora; con el día delante si no lo dice ya el grupo y no es hoy. */
  short: string
  /** Fecha y hora enteras: `title` y lo que oye el lector. */
  full: string
}

/**
 * La hora de un aviso. `dayInHeading`: el `h2` del grupo ya dice el día
 * («Hoy», «Ayer», «1 de octubre»); en «Nuevos» no, y va delante salvo hoy.
 */
export function notificationTime(iso: string, locale: string, now: Date, dayInHeading: boolean): NotificationTime {
  const when = new Date(iso)
  const time = new Intl.DateTimeFormat(dateLocale(locale), { hour: '2-digit', minute: '2-digit', timeZone: CALENDAR_TIME_ZONE }).format(when)
  const sameYear = dayIn(when).slice(0, 4) === dayIn(now).slice(0, 4)
  const date = new Intl.DateTimeFormat(dateLocale(locale), {
    day: 'numeric',
    month: 'short',
    ...(sameYear ? {} : { year: 'numeric' }),
    timeZone: CALENDAR_TIME_ZONE,
  }).format(when)
  const full = new Intl.DateTimeFormat(dateLocale(locale), { dateStyle: 'full', timeStyle: 'short', timeZone: CALENDAR_TIME_ZONE }).format(when)
  const showDay = !dayInHeading && dayIn(when) !== dayIn(now)
  return { short: showDay ? `${date}, ${time}` : time, full }
}

/** Hueco para meter un nombre con su `lang` en una frase traducida: `t(key, { group: SLOT })`. */
export const SLOT = '\u{E000}'

/** Lo que va antes y después del hueco. */
export function aroundSlot(text: string): [string, string] {
  const [before, after = ''] = text.split(SLOT)
  return [before, after]
}
