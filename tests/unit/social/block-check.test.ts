// KULTURA — ¿Bloqueo entre quien mira y el dueño? (páginas públicas /u, /u/l y /r)
import { describe, it, expect, vi, beforeEach } from 'vitest'
import type { SupabaseClient } from '@supabase/supabase-js'

const log = vi.hoisted(() => ({ warn: vi.fn(), error: vi.fn(), info: vi.fn(), debug: vi.fn() }))
vi.mock('@/lib/logger', () => ({ createLogger: () => log }))

import { blockedAmong, hasBlockWith, viewerBlockedWith } from '@/lib/social/block-check'

beforeEach(() => {
  log.warn.mockReset()
  log.error.mockReset()
})

/** Un cliente que contesta, por orden, cada una de `results`. */
function sequence(...results: Array<{ data?: unknown; error?: unknown } | Error>) {
  const rpc = vi.fn()
  for (const r of results) rpc.mockImplementationOnce(async () => {
    if (r instanceof Error) throw r
    return r
  })
  return { supabase: { rpc } as unknown as SupabaseClient, rpc }
}

function client(result: { data?: unknown; error?: unknown } | Error) {
  const rpc = vi.fn(async () => {
    if (result instanceof Error) throw result
    return result
  })
  return { supabase: { rpc } as unknown as SupabaseClient, rpc }
}

describe('hasBlockWith', () => {
  it('pregunta a has_block_with con el otro usuario', async () => {
    const { supabase, rpc } = client({ data: true, error: null })
    expect(await hasBlockWith(supabase, 'owner-1')).toBe(true)
    expect(rpc).toHaveBeenCalledWith('has_block_with', { p_other: 'owner-1' })
  })

  it('sin bloqueo: false', async () => {
    expect(await hasBlockWith(client({ data: false, error: null }).supabase, 'o')).toBe(false)
  })

  it('si falla dos veces (error o excepción): true (no se enseña) y al log solo el código', async () => {
    const a = client({ data: null, error: { code: 'PGRST002', message: 'usuario owner-1' } })
    expect(await hasBlockWith(a.supabase, 'owner-1')).toBe(true)
    expect(a.rpc).toHaveBeenCalledTimes(2)
    expect(log.warn).toHaveBeenCalledWith(expect.any(String), { code: 'PGRST002' })
    expect(log.error).toHaveBeenCalledWith(expect.any(String), { code: 'PGRST002' })
    // Ni el id de la otra persona ni el mensaje (puede llevar datos).
    expect(JSON.stringify([log.warn.mock.calls, log.error.mock.calls])).not.toMatch(/owner-1/)

    const b = client(new TypeError('fetch failed'))
    expect(await hasBlockWith(b.supabase, 'o')).toBe(true)
    expect(b.rpc).toHaveBeenCalledTimes(2)
    expect(log.error).toHaveBeenLastCalledWith(expect.any(String), { code: 'TypeError' })
  })

  it('un fallo suelto se reintenta una vez y vale la segunda respuesta (G0e)', async () => {
    const sinBloqueo = sequence({ data: null, error: { code: '503' } }, { data: false, error: null })
    expect(await hasBlockWith(sinBloqueo.supabase, 'o')).toBe(false)
    expect(sinBloqueo.rpc).toHaveBeenCalledTimes(2)
    expect(log.warn).toHaveBeenCalledWith(expect.any(String), { code: '503' })
    expect(log.error).not.toHaveBeenCalled()

    const conBloqueo = sequence(new Error('red'), { data: true, error: null })
    expect(await hasBlockWith(conBloqueo.supabase, 'o')).toBe(true)
  })

  it('sin fallo, una sola consulta y nada al log', async () => {
    const { supabase, rpc } = client({ data: false, error: null })
    await hasBlockWith(supabase, 'o')
    expect(rpc).toHaveBeenCalledTimes(1)
    expect(log.warn).not.toHaveBeenCalled()
  })
})

describe('blockedAmong', () => {
  it('un fallo suelto ya no esconde a la persona (el aviso de invitación de Avisos)', async () => {
    const { supabase } = sequence({ data: null, error: { code: 'PGRST002' } }, { data: false, error: null })
    expect([...(await blockedAmong(supabase, 'yo', ['inviter']))]).toEqual([])
  })
})

describe('viewerBlockedWith', () => {
  it('sin sesión o siendo el dueño: false y sin consultar', async () => {
    const { supabase, rpc } = client({ data: true, error: null })
    expect(await viewerBlockedWith(supabase, null, 'o')).toBe(false)
    expect(await viewerBlockedWith(supabase, 'o', 'o')).toBe(false)
    expect(rpc).not.toHaveBeenCalled()
  })

  it('con sesión de otra persona: lo que diga la base', async () => {
    expect(await viewerBlockedWith(client({ data: true, error: null }).supabase, 'v', 'o')).toBe(true)
    expect(await viewerBlockedWith(client({ data: false, error: null }).supabase, 'v', 'o')).toBe(false)
  })
})
