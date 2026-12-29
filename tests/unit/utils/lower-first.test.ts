import { describe, expect, it } from 'vitest'
import { lowerFirst } from '@/lib/utils/lower-first'

describe('lowerFirst', () => {
  it.each([
    ['Series', 'es', 'series'],
    ['TV shows', 'en', 'TV shows'],
    ['Video games', 'en', 'video games'],
    ['Ánime', 'es', 'ánime'],
    ['', 'es', ''],
  ])('%s (%s) → %s', (text, locale, out) => {
    expect(lowerFirst(text, locale)).toBe(out)
  })
})
