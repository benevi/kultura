'use client'

// ============================================================
// KULTURA — Descubrir grupos en «Sala» (fase 8.5 G2, bandera SALA_GRUPOS)
// La vista `/groups?ver=descubrir` de `SalaGroups`. Lo mismo que
// `DiscoverGroupsClient` (buscar por nombre, pertenencia, tamaño, 50 por
// página) con los arreglos de la auditoría:
//
// - Búsqueda con etiqueta a la vista (`SalaInput type="search"`) dentro de
//   un `role="search"`; los filtros, dos grupos de radios con forma de chip
//   (una parada de Tab por grupo, flechas): el elegido lleva una marca, no
//   solo color.
// - Cada búsqueda nueva cancela la anterior (`AbortController`, B9): una
//   respuesta lenta de «ci» ya no pisa la de «cine».
// - Lo que pasa se dice en una región `status` que existe desde el principio y
//   también se ve: «Buscando…», «N grupos» o «Ningún grupo con ese nombre».
//   Antes, mientras cargaba la primera vez, no había nada.
// - Un error ya no dice «No se encontraron grupos» (B8): `SalaNotice` con
//   «Reintentar».
// - «Cargar más» dice «Cargando más grupos…» mientras carga (B20) y lleva el
//   foco al primer grupo nuevo.
// - Cada grupo: icono (adorno), el nombre como único enlace y, aparte, los
//   miembros y «ya eres miembro» (antes iba todo dentro del nombre del enlace).
//
// Solo lo carga `SalaGroups` en la vista «Descubrir» (`next/dynamic`).
// ============================================================

import { useCallback, useEffect, useId, useRef, useState } from 'react'
import { useTranslations } from 'next-intl'
import { cn } from '@/lib/utils/index'
import { SalaButton } from '@/components/sala/SalaButton'
import { SalaInput } from '@/components/sala/SalaInput'
import { SalaLink } from '@/components/sala/SalaLink'
import { SalaNotice } from '@/components/sala/SalaNotice'
import { discoverGroups, type DiscoverGroupCard } from '@/lib/groups/client'
import { createLogger } from '@/lib/logger'
import { SalaGroupIcon } from './SalaGroupIcon'

const log = createLogger('SalaDiscoverGroups')

/** Lo que devuelve la API como mucho por página. */
export const DISCOVER_PAGE = 50
/** Espera tras la última tecla antes de buscar. */
export const DISCOVER_DEBOUNCE_MS = 400

type Scope = 'all' | 'joined' | 'unjoined'
type Size = 'all' | 'small' | 'medium' | 'large'
type Phase = 'loading' | 'done' | 'error'

/** Una opción con forma de chip: un radio nativo que ocupa la caja (48 px). */
function Chip({ name, value, checked, onChange, children }: {
  name: string
  value: string
  checked: boolean
  onChange: (value: string) => void
  children: React.ReactNode
}) {
  return (
    <label className="relative inline-flex min-h-sala-target min-w-sala-target cursor-pointer items-center [-webkit-tap-highlight-color:transparent]">
      <input
        type="radio"
        name={name}
        value={value}
        checked={checked}
        onChange={() => onChange(value)}
        className={cn(
          'peer absolute inset-0 m-0 h-full w-full cursor-pointer appearance-none rounded-none border-2 border-sala-ink bg-transparent',
          'checked:bg-sala-ink sala-hover:bg-sala-panel checked:sala-hover:bg-sala-ink',
          'transition-colors duration-sala-fast ease-sala motion-reduce:transition-none',
          'sala-focused:sala-focus forced-colors:appearance-auto'
        )}
      />
      <span className="pointer-events-none relative flex items-center gap-2 px-4 sala-type-label text-sala-ink peer-checked:text-sala-background forced-colors:peer-checked:underline">
        {checked ? (
          <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="square" className="h-4 w-4 shrink-0">
            <path d="M4 10.5l4 4 8-9" />
          </svg>
        ) : null}
        {children}
      </span>
    </label>
  )
}

function ChipGroup({ legend, name, value, options, onChange }: {
  legend: string
  name: string
  value: string
  options: { value: string; label: string }[]
  onChange: (value: string) => void
}) {
  return (
    <fieldset className="m-0 min-w-0 border-0 p-0">
      <legend className="mb-2 p-0 sala-type-label">{legend}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((o) => (
          <Chip key={o.value} name={name} value={o.value} checked={value === o.value} onChange={onChange}>
            {o.label}
          </Chip>
        ))}
      </div>
    </fieldset>
  )
}

/** Separador de datos: un punto a la vista y una coma para el lector de pantalla. */
function Sep() {
  return (
    <>
      <span aria-hidden="true"> · </span>
      <span className="sr-only">, </span>
    </>
  )
}

const isAbort = (err: unknown) => err instanceof DOMException && err.name === 'AbortError'

export function SalaDiscoverGroups({ headingId }: { headingId: string }) {
  const t = useTranslations('groups')
  const tF = useTranslations('filters')
  const te = useTranslations('errors')
  const ids = { scope: useId(), size: useId() }

  const [query, setQuery] = useState('')
  const [scope, setScope] = useState<Scope>('all')
  const [size, setSize] = useState<Size>('all')

  const [groups, setGroups] = useState<DiscoverGroupCard[]>([])
  const [phase, setPhase] = useState<Phase>('loading')
  const [hasMore, setHasMore] = useState(false)
  const [loadingMore, setLoadingMore] = useState(false)
  const [moreFailed, setMoreFailed] = useState(false)
  /** La búsqueda que se ve (para «Reintentar» y para decir «con ese nombre»). */
  const [shown, setShown] = useState({ q: '', scope: 'all' as Scope, size: 'all' as Size })

  const controller = useRef<AbortController | null>(null)
  const links = useRef(new Map<string, HTMLAnchorElement>())
  /** El primer grupo de la página que acaba de llegar con «Cargar más». */
  const focusId = useRef<string | null>(null)

  useEffect(() => {
    if (!focusId.current) return
    const el = links.current.get(focusId.current)
    focusId.current = null
    el?.focus()
  }, [groups])

  const search = useCallback(async (q: string, sc: Scope, sz: Size) => {
    controller.current?.abort()
    const ctrl = new AbortController()
    controller.current = ctrl
    setPhase('loading')
    setLoadingMore(false)
    setMoreFailed(false)
    try {
      const next = await discoverGroups(
        { q: q.trim() || undefined, scope: sc, size: sz, limit: DISCOVER_PAGE, offset: 0 },
        { signal: ctrl.signal }
      )
      if (ctrl.signal.aborted) return
      setGroups(next)
      setHasMore(next.length === DISCOVER_PAGE)
      setShown({ q: q.trim(), scope: sc, size: sz })
      setPhase('done')
    } catch (err) {
      if (isAbort(err) || ctrl.signal.aborted) return
      log.error('Discover groups failed', { err })
      setGroups([])
      setHasMore(false)
      setShown({ q: q.trim(), scope: sc, size: sz })
      setPhase('error')
    }
  }, [])

  // Al escribir, espera a la última tecla; al cambiar un filtro, también (un
  // filtro y una tecla seguidos hacen una sola petición).
  // La primera, sin esperar.
  const first = useRef(true)
  useEffect(() => {
    const wait = first.current ? 0 : DISCOVER_DEBOUNCE_MS
    first.current = false
    const timer = window.setTimeout(() => void search(query, scope, size), wait)
    return () => window.clearTimeout(timer)
  }, [query, scope, size, search])

  // Al salir de la vista, lo que esté en vuelo se cancela.
  useEffect(() => () => controller.current?.abort(), [])

  async function loadMore() {
    if (loadingMore) return
    controller.current?.abort()
    const ctrl = new AbortController()
    controller.current = ctrl
    setLoadingMore(true)
    setMoreFailed(false)
    try {
      const next = await discoverGroups(
        { q: shown.q || undefined, scope: shown.scope, size: shown.size, limit: DISCOVER_PAGE, offset: groups.length },
        { signal: ctrl.signal }
      )
      if (ctrl.signal.aborted) return
      const known = new Set(groups.map((g) => g.id))
      const fresh = next.filter((g) => !known.has(g.id))
      focusId.current = fresh[0]?.id ?? null
      setGroups((prev) => [...prev, ...fresh])
      setHasMore(next.length === DISCOVER_PAGE)
    } catch (err) {
      if (isAbort(err) || ctrl.signal.aborted) return
      log.error('Discover groups (more) failed', { err })
      setMoreFailed(true)
    } finally {
      if (!ctrl.signal.aborted) setLoadingMore(false)
    }
  }

  let status = ''
  if (phase === 'loading') status = t('sala.searching')
  else if (phase === 'done') {
    if (groups.length === 0) status = shown.q ? t('sala.noResultsQuery') : t('sala.noResults')
    else status = hasMore ? t('sala.resultsMore', { count: groups.length }) : t('sala.resultsCount', { count: groups.length })
  }

  return (
    <div className="flex flex-col gap-6" data-sala-discover-groups="">
      <div role="search" className="flex flex-col gap-6">
        <SalaInput
          type="search"
          label={t('sala.searchLabel')}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t('searchPlaceholder')}
          maxLength={60}
          autoComplete="off"
          fieldClassName="max-w-[32rem]"
        />
        <div className="flex flex-col gap-4 sm:flex-row sm:flex-wrap sm:gap-8">
          <ChipGroup
            legend={tF('scope')}
            name={`sala-groups-scope-${ids.scope}`}
            value={scope}
            onChange={(v) => setScope(v as Scope)}
            options={[
              { value: 'all', label: tF('all') },
              { value: 'joined', label: tF('scopeMember') },
              { value: 'unjoined', label: tF('scopeNonMember') },
            ]}
          />
          <ChipGroup
            legend={tF('size')}
            name={`sala-groups-size-${ids.size}`}
            value={size}
            onChange={(v) => setSize(v as Size)}
            options={[
              { value: 'all', label: tF('all') },
              { value: 'small', label: tF('size_1_10') },
              { value: 'medium', label: tF('size_11_50') },
              { value: 'large', label: tF('size_50plus') },
            ]}
          />
        </div>
      </div>

      {/* Siempre montada: lo que llega después se anuncia. También se ve. */}
      <p role="status" data-sala-discover-status="" className="sala-type-small text-sala-ink-secondary">
        {status}
      </p>

      {phase === 'error' ? (
        <SalaNotice
          tone="error"
          action={
            <SalaButton variant="secondary" onClick={() => void search(shown.q, shown.scope, shown.size)}>
              {te('tryAgain')}
            </SalaButton>
          }
        >
          {t('sala.discoverError')}
        </SalaNotice>
      ) : null}

      {groups.length > 0 ? (
        <ul
          role="list"
          aria-labelledby={headingId}
          aria-busy={phase === 'loading' || undefined}
          className={cn('flex list-none flex-col gap-1', phase === 'loading' && 'opacity-60')}
        >
          {groups.map((g) => (
            <li key={g.id} data-sala-discover-group="" className="flex min-h-sala-target items-center gap-3 bg-sala-panel px-4 py-3">
              <SalaGroupIcon name={g.name} icon={g.icon} coverColor={g.coverColor} />
              <div className="min-w-0 flex-1">
                <p className="sala-type-text font-semibold [overflow-wrap:anywhere]">
                  <SalaLink
                    ref={(el: HTMLAnchorElement | null) => {
                      if (el) links.current.set(g.id, el)
                      else links.current.delete(g.id)
                    }}
                    href={`/groups/${g.id}`}
                  >
                    {g.name}
                  </SalaLink>
                </p>
                {g.description ? (
                  <p className="line-clamp-2 sala-type-small text-sala-ink [overflow-wrap:anywhere]">{g.description}</p>
                ) : null}
                <p className="sala-type-small text-sala-ink-secondary">
                  {t('membersCount', { count: g.memberCount })}
                  {g.isMember ? (
                    <>
                      <Sep />
                      {t('sala.memberNote')}
                    </>
                  ) : null}
                </p>
              </div>
            </li>
          ))}
        </ul>
      ) : null}

      {moreFailed ? (
        <SalaNotice tone="error" live="polite">
          {t('sala.discoverError')}
        </SalaNotice>
      ) : null}

      {hasMore && phase === 'done' ? (
        <div>
          <SalaButton variant="secondary" onClick={() => void loadMore()} loading={loadingMore} loadingLabel={t('sala.loadingMore')}>
            {moreFailed ? te('tryAgain') : t('loadMore')}
          </SalaButton>
        </div>
      ) : null}
    </div>
  )
}
