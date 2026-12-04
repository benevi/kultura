// ============================================================
// KULTURA — deleteAccountNow: avisos en bandejas ajenas (fase 8.5 Av0b)
// La cascada de Auth borra los avisos *de* la cuenta, no los que otros
// recibieron de ella (con su nombre y su mensaje). Se borran antes de borrar
// el usuario; si no se puede, la cuenta no se borra y el cron reintenta.
// ============================================================

import { describe, it, expect, beforeEach } from 'vitest'
import type { SupabaseClient } from '@supabase/supabase-js'
import { deleteAccountNow } from '@/lib/account/account-state'

const ME = '11111111-1111-4111-8111-111111111111'

type Step = string
let log: Step[] = []
let fail: { transfer?: boolean; sent?: boolean; joined?: boolean; delete?: boolean } = {}

function fakeAdmin() {
  return {
    rpc: async (fn: string) => {
      log.push(`rpc:${fn}`)
      return fail.transfer ? { data: null, error: { message: 'transfer roto' } } : { data: { groups: 1, lists: 0 }, error: null }
    },
    from: (table: string) => {
      const filters: string[] = []
      let op = ''
      const q = {
        delete: () => {
          op = 'delete'
          return q
        },
        in: (col: string, vals: string[]) => {
          filters.push(`${col}=(${vals.join(',')})`)
          return q
        },
        eq: (col: string, val: string) => {
          filters.push(`${col}=${val}`)
          return q
        },
        then: (resolve: (v: unknown) => unknown) => {
          const entry = `${op}:${table}:${filters.join('&')}`
          log.push(entry)
          const joined = filters.includes('type=invite_accepted')
          const broken = joined ? fail.joined : fail.sent
          return resolve({ error: broken ? { message: 'borrado roto' } : null })
        },
      }
      return q
    },
    auth: {
      admin: {
        deleteUser: async (id: string) => {
          log.push(`deleteUser:${id}`)
          return { error: fail.delete ? { message: 'auth roto' } : null }
        },
      },
    },
  } as unknown as SupabaseClient
}

beforeEach(() => {
  log = []
  fail = {}
})

describe('deleteAccountNow', () => {
  it('traspasa, borra sus avisos en bandejas ajenas y después el usuario', async () => {
    const res = await deleteAccountNow(fakeAdmin(), ME)
    expect(res).toEqual({ ok: true, transferred: { groups: 1, lists: 0 } })
    expect(log).toEqual([
      'rpc:transfer_owned_content',
      `delete:notifications:type=(recommendation,list_invite,group_invite)&payload->>fromUserId=${ME}`,
      `delete:notifications:type=invite_accepted&payload->>userId=${ME}`,
      `deleteUser:${ME}`,
    ])
  })

  it('si el traspaso falla, no toca los avisos ni el usuario', async () => {
    fail.transfer = true
    const res = await deleteAccountNow(fakeAdmin(), ME)
    expect(res).toMatchObject({ ok: false, step: 'transfer' })
    expect(log).toEqual(['rpc:transfer_owned_content'])
  })

  it.each([['sent' as const], ['joined' as const]])(
    'si no se pueden borrar los avisos (%s), la cuenta no se borra',
    async (which) => {
      fail[which] = true
      const res = await deleteAccountNow(fakeAdmin(), ME)
      expect(res).toEqual({ ok: false, step: 'notifications', message: 'borrado roto' })
      expect(log.some((l) => l.startsWith('deleteUser'))).toBe(false)
    }
  )

  it('si Auth falla, lo dice con su paso (los avisos ya no están: reintentar no cambia nada)', async () => {
    fail.delete = true
    const res = await deleteAccountNow(fakeAdmin(), ME)
    expect(res).toEqual({ ok: false, step: 'delete', message: 'auth roto' })
  })
})
