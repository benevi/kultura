// @vitest-environment node
/**
 * Fase 8.5 · Frontera: `own-private` lee con el service role las columnas que
 * solo ve su dueño. Nunca debe llegar al navegador.
 */
import { describe, it, expect } from 'vitest'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import path from 'node:path'

const ROOT = path.resolve(__dirname, '../../..')
const read = (p: string) => readFileSync(path.join(ROOT, p), 'utf8')

function walk(dir: string): string[] {
  return readdirSync(path.join(ROOT, dir)).flatMap((name) => {
    const rel = path.join(dir, name)
    return statSync(path.join(ROOT, rel)).isDirectory() ? walk(rel) : [rel]
  })
}

describe('own-private · frontera', () => {
  it('lleva server-only', () => {
    expect(read('src/lib/account/own-private.ts')).toMatch(/^import 'server-only'$/m)
  })

  it('ningún archivo de cliente lo importa', () => {
    const files = walk('src').filter((f) => /\.(tsx?|jsx?)$/.test(f))
    const clientFiles = files.filter((f) => /^['"]use client['"]/m.test(read(f)))
    expect(clientFiles.length).toBeGreaterThan(10)
    for (const f of clientFiles) expect(/['"](@\/lib\/account\/|\.\/)own-private['"]/.test(read(f)), f).toBe(false)
  })
})
