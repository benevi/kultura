// ============================================================
// KULTURA — El filtro de /calendar en «Sala» (fase 8.5 Cal3)
//
// Enlaces con aspecto de botón (`?type=`), de servidor y sin JS:
// - Solo los formatos que tienen fechas en la biblioteca (más el elegido, si
//   la dirección pide uno que ya no tiene), en plural: «Series», «Películas».
//   Con uno solo no hay nada que filtrar y no se pinta (K14).
// - Se parten en líneas en vez de desplazarse: el anillo de foco no queda
//   recortado por un `overflow` (K5).
// - El elegido lo dice la forma, no solo el color: lleno y con la marca (K6),
//   y `aria-current="page"`: cada filtro es una dirección.
// ============================================================

import { Link } from '@/i18n/navigation'
import { SalaCheckIcon } from '@/components/sala/SalaCheckIcon'
import { CONTENIDO, TEXTO, salaButtonClasses } from '@/components/sala/sala-button-classes'
import { FILTER_TYPES, type FilterType } from '@/components/calendar/CalendarParts'
import type { CalendarT } from '@/lib/calendar/format'

/** Los formatos que se ofrecen: los que tienen fechas y el elegido, en el orden de siempre. */
export function calendarFilterFormats(present: Iterable<string>, filter: FilterType | null): FilterType[] {
  const have = new Set<string>(present)
  return FILTER_TYPES.filter((type) => have.has(type) || type === filter)
}

export function SalaCalendarFilter({
  formats,
  filter,
  label,
  allLabel,
  tFormat,
}: {
  formats: FilterType[]
  filter: FilterType | null
  label: string
  allLabel: string
  /** Nombres en plural (`filters`). */
  tFormat: CalendarT
}) {
  if (formats.length < 2 && !filter) return null
  return (
    <nav aria-label={label} data-sala-calendar-filter="" className="mb-8">
      <ul role="list" className="flex list-none flex-wrap gap-2">
        {[null, ...formats].map((type) => {
          const active = type === filter
          return (
            <li key={type ?? 'all'}>
              <Link
                href={type ? `/calendar?type=${type}` : '/calendar'}
                aria-current={active ? 'page' : undefined}
                className={salaButtonClasses(active ? 'primary' : 'secondary', 'px-4')}
              >
                <span className={CONTENIDO}>
                  {active ? (
                    <span aria-hidden="true" className="inline-flex shrink-0">
                      <SalaCheckIcon />
                    </span>
                  ) : null}
                  <span className={TEXTO}>{type ? tFormat(type) : allLabel}</span>
                </span>
              </Link>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
