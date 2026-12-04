// ============================================================
// KULTURA — Campana de la cabecera (ACC-7, ACC-10, MOV-4).
// ============================================================

import { render, screen } from '@testing-library/react'
import { describe, it, expect, vi, beforeEach } from 'vitest'

// Los textos de verdad (Av0d): el nombre es lo que oye el lector y lo que
// dice quien usa control por voz.
vi.mock('next-intl', async () => {
  const { createTranslator } = await vi.importActual<typeof import('next-intl')>('next-intl')
  const messages = (await import('../../../messages/es.json')).default
  const t = createTranslator({ locale: 'es', messages, namespace: 'nav' })
  return { useTranslations: () => t }
})

const mockPathname = vi.hoisted(() => ({ value: '/home' }))
vi.mock('@/i18n/navigation', () => ({
  Link: ({ href, children, className, ...rest }: { href: string; children?: React.ReactNode; className?: string }) => (
    <a href={href} className={className} {...rest}>{children}</a>
  ),
  usePathname: () => mockPathname.value,
}))

import { NotificationsBell } from '@/components/layout/NotificationsBell'

describe('NotificationsBell', () => {
  beforeEach(() => {
    mockPathname.value = '/home'
  })

  it('sin no leídas: sin contador y nombre simple', () => {
    render(<NotificationsBell unreadCount={0} />)
    expect(screen.getByRole('link', { name: 'Avisos' })).toHaveAttribute('href', '/notifications')
    expect(screen.queryByText(/^\d+$/)).toBeNull()
  })

  it('el contador va en el nombre accesible; el número pintado es decorativo', () => {
    render(<NotificationsBell unreadCount={3} />)
    expect(screen.getByRole('link', { name: 'Avisos: 3 sin leer' })).toBeInTheDocument()
    expect(screen.getByText('3')).toHaveAttribute('aria-hidden')
  })

  it('más de 99 → 99+, y el nombre dice lo mismo (A19)', () => {
    render(<NotificationsBell unreadCount={100} />)
    expect(screen.getByText('99+')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Avisos: más de 99 sin leer' })).toBeInTheDocument()
  })

  it('con 1 sin leer', () => {
    render(<NotificationsBell unreadCount={1} />)
    expect(screen.getByRole('link', { name: 'Avisos: 1 sin leer' })).toBeInTheDocument()
  })

  it('caja de 44×44 con radio 16', () => {
    render(<NotificationsBell unreadCount={0} />)
    const cls = screen.getByRole('link').className
    expect(cls).toContain('w-11')
    expect(cls).toContain('h-11')
    expect(cls).toContain('rounded-2xl')
  })

  // Regresión: con `x-pathname` en el layout, el aria-current se quedaba con
  // la página de entrada porque el layout no se repinta al navegar.
  it('aria-current sigue a la ruta del cliente al navegar', () => {
    const { rerender } = render(<NotificationsBell unreadCount={0} />)
    expect(screen.getByRole('link')).not.toHaveAttribute('aria-current')
    mockPathname.value = '/notifications'
    rerender(<NotificationsBell unreadCount={0} />)
    expect(screen.getByRole('link')).toHaveAttribute('aria-current', 'page')
    mockPathname.value = '/discover'
    rerender(<NotificationsBell unreadCount={0} />)
    expect(screen.getByRole('link')).not.toHaveAttribute('aria-current')
  })

  // Fase 8.5 Av0a: el número viene del layout, que no se repinta al navegar.
  // En Avisos todo queda leído: la campana no cuenta nada ahí.
  it('en /notifications no cuenta: ni número ni «sin leer» en el nombre', () => {
    mockPathname.value = '/notifications'
    render(<NotificationsBell unreadCount={3} />)
    expect(screen.getByRole('link', { name: 'Avisos' })).toHaveAttribute('aria-current', 'page')
    expect(screen.queryByText('3')).toBeNull()
  })

  it('fuera de Avisos vuelve a contar lo que diga el layout', () => {
    mockPathname.value = '/notifications'
    const { rerender } = render(<NotificationsBell unreadCount={3} />)
    mockPathname.value = '/home'
    rerender(<NotificationsBell unreadCount={3} />)
    expect(screen.getByRole('link', { name: 'Avisos: 3 sin leer' })).toBeInTheDocument()
  })
})
