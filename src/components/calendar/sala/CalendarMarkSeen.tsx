'use client'

// ============================================================
// KULTURA — «Visto» / «Leído» en una fila del calendario (fase 8.5 Cal5)
//
// Un botón que se pulsa y se queda pulsado (`aria-pressed`), como los filtros
// de la Biblioteca: el estado lo dice la marca, no solo el color. Al pulsarlo
// se guarda el progreso hasta ese episodio o capítulo (al instante; si el
// servidor falla, vuelve atrás y se avisa) y sale un aviso con «Deshacer».
// Volver a pulsarlo hace lo mismo que «Deshacer»: guarda lo de antes.
// El foco no se mueve: el botón sigue donde estaba. Los textos llegan ya
// traducidos del servidor (el calendario no manda sus textos al cliente).
// ============================================================

import { useRef, useState } from 'react'
import { SalaButton } from '@/components/sala/SalaButton'
import { SalaCheckIcon } from '@/components/sala/SalaCheckIcon'
import { useSalaToast } from '@/components/sala/SalaToast'
import { saveLibraryEntry } from '@/lib/library/actions'
import type { LibraryPayloadWithProgress, ProgressValue } from '@/lib/library/progress'
import type { LibraryPayload } from '@/types/library'

export interface CalendarMarkSeenLabels {
  /** «Visto» / «Leído». */
  label: string
  /** Para el lector: el título y lo que pasa («Frieren, Episodio 12»). */
  context: string
  done: string
  undone: string
  failed: string
  undo: string
}

export function CalendarMarkSeen({
  mediaId,
  marked,
  before,
  labels,
}: {
  mediaId: string
  /** Lo que se guarda al marcar. */
  marked: ProgressValue
  /** Lo guardado antes (vuelve con «Deshacer»). */
  before: ProgressValue | null
  labels: CalendarMarkSeenLabels
}) {
  const toast = useSalaToast()
  const [pressed, setPressedState] = useState(false)
  // El «Deshacer» del aviso llama a `save` más tarde: lee el estado de aquí, no el de su cierre.
  const pressedNow = useRef(false)
  const setPressed = (v: boolean) => {
    pressedNow.current = v
    setPressedState(v)
  }
  // Un toque muy seguido no manda dos peticiones a la vez: el último se guarda
  // al acabar la que está en curso (no se pierde en silencio).
  const busy = useRef(false)
  const pending = useRef<{ progress: ProgressValue | null; next: boolean } | null>(null)

  async function save(progress: ProgressValue | null, next: boolean) {
    if (busy.current) {
      pending.current = { progress, next }
      return
    }
    const prev = pressedNow.current
    if (prev === next) {
      // «Deshacer» del aviso cuando ya se desmarcó con el botón: se dice, no se calla.
      if (!next) toast.show({ message: labels.undone, type: 'info' })
      return
    }
    busy.current = true
    setPressed(next)
    try {
      const payload: LibraryPayloadWithProgress = { mediaId, status: 'in_progress', progress }
      await saveLibraryEntry(payload as LibraryPayload)
      if (next) {
        toast.show({
          message: labels.done,
          type: 'success',
          action: { label: labels.undo, onAction: () => void save(before, false) },
        })
      } else {
        toast.show({ message: labels.undone, type: 'info' })
      }
    } catch {
      setPressed(prev)
      toast.showError(labels.failed)
    } finally {
      busy.current = false
      const queued = pending.current
      pending.current = null
      if (queued) void save(queued.progress, queued.next)
    }
  }

  return (
    <SalaButton
      variant={pressed ? 'primary' : 'secondary'}
      aria-pressed={pressed}
      // Nombre completo con el título; empieza por el texto visible (WCAG 2.5.3).
      aria-label={`${labels.label}: ${labels.context}`}
      icon={pressed ? <SalaCheckIcon /> : undefined}
      // Mismo ancho pulsado o no: la fila no cambia de forma bajo el dedo.
      className="min-w-[6.75rem] justify-center px-4"
      data-calendar-mark=""
      onClick={() => void (pressed ? save(before, false) : save(marked, true))}
    >
      {labels.label}
    </SalaButton>
  )
}
