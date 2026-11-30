'use client'

// ============================================================
// KULTURA — Ajustes › Mis plataformas: estado y guardado (F-25, PRO-6)
//
// Sacado de `PlatformsSection` (fase 8.5 A2) para que la sección de hoy y la
// de «Sala» guarden igual: con una pausa corta que agrupa varios toques,
// `PUT /api/settings/platforms` y, si se sale con un cambio a medias, se manda
// ya (`keepalive`). Si falla, vuelve a lo último guardado.
// ============================================================

import { useEffect, useRef, useState } from 'react'
import { apiFetch } from '@/lib/api/client'
import type { PlatformsPut } from '@/lib/api/contracts/settings'
import { PLATFORMS_BY_REGION, type PlatformRegion } from '@/lib/platforms/platforms'

export const PLATFORMS_SAVE_DELAY_MS = 700

export type PlatformsSaveState = 'idle' | 'saving' | 'saved' | 'error'

export function usePlatformsSettings(initialServices: number[], initialRegion: PlatformRegion) {
  const [services, setServices] = useState<number[]>(initialServices)
  const [region, setRegion] = useState<PlatformRegion>(initialRegion)
  const [state, setState] = useState<PlatformsSaveState>('idle')
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const pending = useRef<{ services: number[]; region: PlatformRegion } | null>(null)
  const saved = useRef({ services: initialServices, region: initialRegion })

  const catalog = PLATFORMS_BY_REGION[region]

  async function flush(keepalive = false) {
    const next = pending.current
    pending.current = null
    timer.current = null
    if (!next) return
    try {
      const body: PlatformsPut = { services: next.services, region: next.region }
      // `keepalive`: al salir de Ajustes la petición sigue aunque se desmonte.
      await apiFetch<null>('/api/settings/platforms', { method: 'PUT', json: body, keepalive })
      saved.current = next
      if (!pending.current) setState('saved')
    } catch {
      setServices(saved.current.services)
      setRegion(saved.current.region)
      setState('error')
    }
  }

  function schedule(next: { services: number[]; region: PlatformRegion }) {
    pending.current = next
    setState('saving')
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(() => void flush(), PLATFORMS_SAVE_DELAY_MS)
  }

  // Si se sale de Ajustes con un cambio a medias, se guarda ya.
  useEffect(
    () => () => {
      if (timer.current) {
        clearTimeout(timer.current)
        void flush(true)
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  )

  function toggle(id: number) {
    const next = services.includes(id) ? services.filter((s) => s !== id) : [...services, id]
    setServices(next)
    schedule({ services: next, region })
  }

  function changeRegion(value: string) {
    const nextRegion = value as PlatformRegion
    // Lo marcado que no existe en el catálogo nuevo se quita (no quedaría a la vista).
    const ids = new Set(PLATFORMS_BY_REGION[nextRegion].map((p) => p.id))
    const nextServices = services.filter((s) => ids.has(s))
    setRegion(nextRegion)
    setServices(nextServices)
    schedule({ services: nextServices, region: nextRegion })
  }

  const selectedHere = catalog.filter((p) => services.includes(p.id)).length

  return { services, region, state, catalog, selectedHere, toggle, changeRegion }
}
