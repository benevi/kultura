// Biblioteca y Descubrir: con «Sala», su esqueleto; sin ella, el de siempre.
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'

const { biblioteca, descubrir } = vi.hoisted(() => ({ biblioteca: vi.fn(), descubrir: vi.fn() }))
vi.mock('@/lib/flags/sala', () => ({ salaBibliotecaEnabled: biblioteca, salaDescubrirEnabled: descubrir }))
vi.mock('next-intl/server', () => ({ getTranslations: async () => (key: string) => key }))
vi.mock('@/components/library/sala/SalaGridSkeletonLazy', async () => ({
  SalaGridSkeletonLazy: (await import('@/components/library/sala/SalaGridSkeleton')).SalaGridSkeleton,
}))

import LibraryLoading from '@/app/[locale]/(app)/library/loading'
import DiscoverLoading from '@/app/[locale]/(app)/discover/loading'

beforeEach(() => {
  biblioteca.mockReset()
  descubrir.mockReset()
})

describe('esqueletos de rejilla', () => {
  it.each([
    ['Biblioteca', LibraryLoading, biblioteca],
    ['Descubrir', DiscoverLoading, descubrir],
  ])('%s: el de «Sala» solo con su bandera, y anuncia la carga una vez', async (_name, Loading, flag) => {
    flag.mockResolvedValue(true)
    const { container, unmount } = render(await Loading())
    expect(container.querySelector('[data-sala-grid-skeleton]')).not.toBeNull()
    expect(screen.getAllByRole('status')).toHaveLength(1)
    unmount()

    flag.mockResolvedValue(false)
    const old = render(await Loading())
    expect(old.container.querySelector('[data-sala-grid-skeleton]')).toBeNull()
    expect(old.container.querySelector('main')).not.toBeNull()
  })
})
