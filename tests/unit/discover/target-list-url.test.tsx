// @vitest-environment jsdom
// «Añadir título» desde una lista: `list` sigue en la URL de Descubrir.
import { renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const { push, state } = vi.hoisted(() => ({ push: vi.fn(), state: { search: '' } }))
vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams(state.search) }))
vi.mock('@/i18n/navigation', () => ({ useRouter: () => ({ push }) }))

import { useDiscoverUrl } from '@/hooks/useDiscoverUrl'

const lastUrl = () => new URLSearchParams(String(push.mock.lastCall![0]).split('?')[1])

beforeEach(() => push.mockClear())

describe('la lista de destino en la URL de Descubrir', () => {
  it('se conserva al cambiar de tipo, buscar, borrar la búsqueda y quitar filtros', () => {
    state.search = 'type=movie&list=l1&genre=drama'
    const { result } = renderHook(() => useDiscoverUrl('movie', ''))
    for (const act of [
      () => result.current.changeType('tv'),
      () => result.current.submitSearch('dune'),
      () => result.current.resetToCatalog(),
      () => result.current.clearFilters(),
    ]) {
      act()
      expect(lastUrl().get('list')).toBe('l1')
      expect(lastUrl().get('genre')).toBeNull()
    }
  })

  it('sin lista, las URL de siempre', () => {
    state.search = 'type=movie'
    const { result } = renderHook(() => useDiscoverUrl('movie', ''))
    result.current.resetToCatalog()
    expect(push).toHaveBeenLastCalledWith('/discover?type=movie&page=1')
  })
})
