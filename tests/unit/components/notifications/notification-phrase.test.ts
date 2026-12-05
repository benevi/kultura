// ============================================================
// KULTURA — Qué dice cada aviso en «Sala» (fase 8.5 Av2): persona, verbo,
// objeto con enlace y `lang`, mensaje, invitación y hora (zona de Madrid).
// ============================================================

import { describe, it, expect } from 'vitest'
import { aroundSlot, notificationPhrase, notificationTime, SLOT } from '@/components/notifications/sala/notification-phrase'
import type { AppNotification } from '@/lib/social/notifications'

const n = (type: string, payload: Record<string, unknown>, extra: Partial<AppNotification> = {}): AppNotification =>
  ({ id: 'n1', type, payload, readAt: null, createdAt: '2026-12-14T15:05:00Z', ...extra }) as AppNotification

describe('notificationPhrase', () => {
  it('recomendación: persona de hoy, obra con enlace y `lang`, mensaje entero y portada', () => {
    const p = notificationPhrase(
      n(
        'recommendation',
        { fromUsername: 'nombre_viejo', mediaId: 'anime_52991', mediaTitle: '葬送のフリーレン', message: 'Tienes que verla' },
        { person: { username: 'lucia_lee', avatarInitials: 'LL', avatarColor: null, avatarIcon: null }, poster: 'https://img/p.jpg' }
      )
    )!
    expect(p.username).toBe('lucia_lee')
    expect(p.verb).toBe('recommendedYou')
    expect(p.object).toEqual({ text: '葬送のフリーレン', lang: 'ja', href: '/media/anime/52991' })
    expect(p.message).toEqual({ text: 'Tienes que verla', lang: null })
    expect(p.poster).toEqual({ src: 'https://img/p.jpg', title: '葬送のフリーレン', format: 'anime' })
  })

  it('sin perfil encontrado, el nombre guardado; sin título, sin objeto ni portada', () => {
    const p = notificationPhrase(n('recommendation', { fromUsername: 'ana', mediaId: 'movie_1' }, { person: null }))!
    expect(p.username).toBe('ana')
    expect(p.object).toBeNull()
    expect(p.poster).toBeNull()
  })

  it('lista: el nombre con su `lang` y su enlace', () => {
    const p = notificationPhrase(n('list_invite', { fromUsername: 'ana', listId: 'l1', listName: '한국 영화' }))!
    expect(p.verb).toBe('invitedYou')
    expect(p.object).toEqual({ text: '한국 영화', lang: 'ko', href: '/lists/l1' })
    expect(p.invite).toBeNull()
  })

  it('grupo privado sin abrir: sin enlace; abierta mientras esté pendiente', () => {
    const payload = { fromUsername: 'ana', groupId: 'g1', groupName: 'Cine', invitationId: 'i1' }
    const pending = notificationPhrase(n('group_invite', payload), { pendingIds: ['i1'], readableGroupIds: [] })!
    expect(pending.object).toEqual({ text: 'Cine', lang: null, href: null })
    expect(pending.invite).toEqual({ invitationId: 'i1', group: { text: 'Cine', lang: null }, groupHref: null, pending: true })
    const answered = notificationPhrase(n('group_invite', payload), { pendingIds: [], readableGroupIds: ['g1'] })!
    expect(answered.invite).toMatchObject({ pending: false, groupHref: '/groups/g1' })
    // Sin saber qué sigue pendiente (`null`), los botones salen.
    expect(notificationPhrase(n('group_invite', payload), { pendingIds: null, readableGroupIds: [] })!.invite!.pending).toBe(true)
  })

  it('alguien entró con tu invitación: sin objeto; sin nombre, `null`', () => {
    const p = notificationPhrase(n('invite_accepted', {}))!
    expect(p).toMatchObject({ verb: 'joinedWithInvite', username: null, object: null })
  })

  it('un tipo que no se conoce no tiene frase (A21)', () => {
    expect(notificationPhrase(n('friend_request', { fromUsername: 'ana' }))).toBeNull()
  })
})

describe('notificationTime', () => {
  const now = new Date('2026-12-14T20:00:00Z')
  it('en un grupo por día, solo la hora de Madrid; entera para el lector', () => {
    const t = notificationTime('2026-12-14T15:05:00Z', 'es', now, true)
    expect(t.short).toBe('16:05')
    expect(t.full).toBe('lunes, 14 de diciembre de 2026, 16:05')
  })
  it('en «Nuevos», el día delante salvo hoy, y el año si no es este', () => {
    expect(notificationTime('2026-12-14T15:05:00Z', 'es', now, false).short).toBe('16:05')
    expect(notificationTime('2026-12-10T15:05:00Z', 'es', now, false).short).toBe('10 dic, 16:05')
    expect(notificationTime('2025-12-10T15:05:00Z', 'en', now, false).short).toBe('Dec 10, 2025, 04:05 PM')
  })
})

describe('aroundSlot', () => {
  it('parte la frase por el hueco', () => {
    expect(aroundSlot(`Aceptar la invitación a ${SLOT}`)).toEqual(['Aceptar la invitación a ', ''])
    expect(aroundSlot(`«${SLOT}»`)).toEqual(['«', '»'])
  })
})
