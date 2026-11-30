'use client'

// ============================================================
// KULTURA — Ajustes en «Sala»: aviso al salir con el perfil sin guardar
// (fase 8.5 A1, [P3], B5)
//
// Con cambios en el perfil sin guardar:
// - cerrar la pestaña o recargar: el aviso del navegador (`beforeunload`);
// - pulsar un enlace de la app (cabecera, pie, menú): se para y la pantalla
//   pregunta con su diálogo («Seguir editando» / «Salir sin guardar»);
// - lo que la pantalla haga por su cuenta y saque de aquí (cambiar el idioma):
//   pasa por `guard(accion)`, que pregunta igual.
//
// No se paran los enlaces con tecla (Ctrl/Cmd/Mayús: abren otra pestaña y no
// se pierde nada), los de otra ventana o descarga, ni las anclas de esta
// página. El botón «atrás» del navegador no se puede parar sin romper el
// historial: ahí no hay aviso.
// ============================================================

import { useCallback, useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'

type Pending = { kind: 'href'; href: string } | { kind: 'action'; run: () => void }

/** Un clic en un enlace que saca de la página y se puede parar (o `null`). */
export function leavingHref(event: MouseEvent, here: Location): string | null {
  if (event.defaultPrevented || event.button !== 0) return null
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return null
  const target = event.target instanceof Element ? event.target.closest('a[href]') : null
  if (!(target instanceof HTMLAnchorElement)) return null
  if (target.target && target.target !== '_self') return null
  if (target.hasAttribute('download')) return null
  const url = new URL(target.href, here.href)
  if (url.origin !== here.origin) return null
  // Un ancla de esta misma página no sale de ella.
  if (url.pathname === here.pathname && url.search === here.search && url.hash) return null
  return `${url.pathname}${url.search}${url.hash}`
}

export function useUnsavedGuard(dirty: boolean) {
  const router = useRouter()
  const [pending, setPending] = useState<Pending | null>(null)
  const dirtyRef = useRef(dirty)
  useEffect(() => {
    dirtyRef.current = dirty
  }, [dirty])

  useEffect(() => {
    if (!dirty) return
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault()
      // Los navegadores aún lo piden para enseñar el aviso; el texto lo ponen ellos.
      e.returnValue = ''
    }
    // En captura y en `document`: antes que el `onClick` de `<Link>` (React
    // escucha en la raíz), para que no navegue.
    const onClick = (e: MouseEvent) => {
      if (!dirtyRef.current) return
      const href = leavingHref(e, window.location)
      if (!href) return
      e.preventDefault()
      e.stopPropagation()
      setPending({ kind: 'href', href })
    }
    window.addEventListener('beforeunload', onBeforeUnload)
    document.addEventListener('click', onClick, true)
    return () => {
      window.removeEventListener('beforeunload', onBeforeUnload)
      document.removeEventListener('click', onClick, true)
    }
  }, [dirty])

  /** Hace `run` ya, o pregunta antes si hay cambios sin guardar. */
  const guard = useCallback((run: () => void) => {
    if (dirtyRef.current) setPending({ kind: 'action', run })
    else run()
  }, [])

  const stay = useCallback(() => setPending(null), [])

  const leave = useCallback(() => {
    const next = pending
    setPending(null)
    if (!next) return
    // Ya no se pregunta: se sale sin guardar.
    dirtyRef.current = false
    if (next.kind === 'href') router.push(next.href)
    else next.run()
  }, [pending, router])

  return { asking: pending !== null, guard, stay, leave }
}
