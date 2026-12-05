// ============================================================
// KULTURA — Avisos en «Sala» (fase 8.5 Av1, A11): «Nuevos (N)» con lo que
// estaba sin leer al abrir y un grupo por día, cada uno con su `h2` y una
// lista que lo lleva de nombre; vacío con `SalaBlockState` y enlace a Amigos.
// Las filas siguen siendo las de hoy (Av2).
// ============================================================

import { render, screen, within } from '@testing-library/react'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

vi.mock('next-intl', () => ({
  useTranslations: (ns?: string) => (key: string, values?: Record<string, unknown>) =>
    `${ns}.${key}${values ? `(${Object.values(values).join(',')})` : ''}`,
  useLocale: () => 'es',
}))
vi.mock('@/i18n/navigation', () => ({
  Link: ({ children, href, ...rest }: { children: React.ReactNode; href: string }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
  useRouter: () => ({ refresh: vi.fn() }),
}))

import { SalaNotificationsList } from '@/components/notifications/sala/SalaNotificationsList'
import type { AppNotification } from '@/lib/social/notifications'

// «Ahora» llega del servidor: el reloj del navegador no cuenta.
const NOW = '2026-12-14T12:00:00Z'
function aviso(id: string, createdAt: string, readAt: string | null): AppNotification {
  return { id, type: 'invite_accepted', payload: { fromUsername: `persona_${id}` }, readAt, createdAt }
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2027-03-01T12:00:00Z'))
})
afterEach(() => vi.useRealTimers())

describe('SalaNotificationsList', () => {
  it('«Nuevos (N)» arriba y después Hoy, Ayer y la fecha, cada lista con el nombre de su h2', () => {
    render(
      <SalaNotificationsList
        now={NOW}
        notifications={[
          aviso('n1', '2026-12-14T11:00:00Z', null),
          aviso('n2', '2026-12-14T09:00:00Z', '2026-12-14T09:30:00Z'),
          aviso('n3', '2026-12-13T09:00:00Z', null),
          aviso('n4', '2026-12-13T08:00:00Z', '2026-12-13T09:00:00Z'),
          aviso('n5', '2026-11-30T08:00:00Z', '2026-12-01T09:00:00Z'),
        ]}
      />
    )
    const headings = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)
    expect(headings).toEqual(['notifications.salaNew(2)', 'chat.sala.today', 'chat.sala.yesterday', '30 de noviembre'])
    const lists = screen.getAllByRole('list')
    expect(lists).toHaveLength(4)
    const names = lists.map((l) => l.getAttribute('aria-labelledby')).map((id) => document.getElementById(id!)?.textContent)
    expect(names).toEqual(headings)
    // Los nuevos (sin leer al abrir) no se repiten en su día.
    const nuevos = within(screen.getByRole('list', { name: 'notifications.salaNew(2)' }))
    expect(nuevos.getAllByRole('listitem')).toHaveLength(2)
    expect(nuevos.getByText('@persona_n1')).toBeInTheDocument()
    expect(nuevos.getByText('@persona_n3')).toBeInTheDocument()
    expect(within(screen.getByRole('list', { name: 'chat.sala.today' })).getAllByRole('listitem')).toHaveLength(1)
    // Av2: «Nuevo» delante de lo que se lee en cada nueva, y en ninguna otra.
    expect(nuevos.getAllByText('notifications.sala.new.')).toHaveLength(2)
    expect(screen.getAllByText('notifications.sala.new.')).toHaveLength(2)
  })

  it('sin nada sin leer, sin «Nuevos»', () => {
    render(<SalaNotificationsList now={NOW} notifications={[aviso('n1', '2026-12-14T11:00:00Z', '2026-12-14T11:05:00Z')]} />)
    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual(['chat.sala.today'])
  })

  it('vacío: SalaBlockState con h2 y enlace a Amigos', () => {
    render(<SalaNotificationsList now={NOW} notifications={[]} />)
    expect(screen.getByRole('heading', { level: 2, name: 'notifications.noNotifications' })).toBeInTheDocument()
    expect(screen.getByText('notifications.noNotificationsHint')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'chat.sala.goToFriends' })).toHaveAttribute('href', '/friends')
    expect(screen.queryByRole('list')).toBeNull()
  })

  it('un tipo que no se conoce no sale ni cuenta en «Nuevos» (A21)', () => {
    const raro = { ...aviso('n9', '2026-12-14T11:00:00Z', null), type: 'friend_request' } as unknown as AppNotification
    render(<SalaNotificationsList now={NOW} notifications={[raro, aviso('n1', '2026-12-14T10:00:00Z', null)]} />)
    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual(['notifications.salaNew(1)'])
    expect(screen.getAllByRole('listitem')).toHaveLength(1)
  })
})
