'use client'

// ============================================================
// KULTURA — «Unirse» / «Salir del grupo» (G0c)
// La acción va explícita (`join` o `leave`): una página desfasada ya no saca
// del grupo a quien pulsa «Unirse». Salir pide confirmación; al salir de un
// privado la página deja de existir para ti, así que se vuelve a /groups.
// ============================================================

import { useEffect, useRef, useState } from 'react'
import { useTranslations } from 'next-intl'
import { useRouter } from '@/i18n/navigation'
import { KButton } from '@/components/ui/KButton'
import { useToastContext } from '@/components/ui/ToastProvider'
import { InlineConfirm } from '@/components/social/ReportButton'
import { ApiError } from '@/lib/api/client'
import { setGroupMembership } from '@/lib/groups/client'
import { GROUP_ERRORS } from '@/lib/groups/errors'

const REFRESH_RETRY_MS = 1500
const REFRESH_RETRIES = 3

interface Props {
  groupId: string
  groupName: string
  isMember: boolean
  isOwner: boolean
  isPublic: boolean
}

export function JoinGroupButton({ groupId, groupName, isMember, isOwner, isPublic }: Props) {
  const t = useTranslations('groups')
  const router = useRouter()
  const { show } = useToastContext()
  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [announce, setAnnounce] = useState('')
  const buttonRef = useRef<HTMLButtonElement>(null)
  // G0d: lo último que dijo el servidor (`isMember`) y el reintento pendiente.
  const memberNow = useRef(isMember)
  const retry = useRef<ReturnType<typeof setInterval> | null>(null)

  useEffect(() => {
    memberNow.current = isMember
  }, [isMember])

  useEffect(() => () => {
    if (retry.current) clearInterval(retry.current)
  }, [])

  if (isOwner) return null

  /**
   * Refresca la página hasta que el servidor diga `expected`. A veces el
   * `router.refresh()` de Next trae la respuesta buena y aun así no la pinta
   * (la página se queda como antes hasta la siguiente actualización; visto en
   * el CUJ de grupos, ~1 de cada 20). Se reintenta cada 1,5 s, como mucho 3 veces.
   */
  function refreshUntil(expected: boolean) {
    if (retry.current) clearInterval(retry.current)
    router.refresh()
    let tries = 0
    retry.current = setInterval(() => {
      if (memberNow.current === expected || tries >= REFRESH_RETRIES) {
        if (retry.current) clearInterval(retry.current)
        retry.current = null
        return
      }
      tries += 1
      router.refresh()
    }, REFRESH_RETRY_MS)
  }

  /** Tras cerrar la confirmación, el foco vuelve al botón (que ya puede decir «Unirse»). */
  function focusButton() {
    requestAnimationFrame(() => buttonRef.current?.focus())
  }

  async function join() {
    setBusy(true)
    setError(null)
    setAnnounce('')
    try {
      await setGroupMembership(groupId, 'join')
      setAnnounce(t('joinedNamed', { name: groupName }))
      refreshUntil(true)
    } catch (err) {
      // F-11: vetado por el dueño (o grupo privado): mensaje propio.
      const notAllowed = err instanceof ApiError && err.message === GROUP_ERRORS.joinNotAllowed
      setError(notAllowed ? t('joinNotAllowed') : t('joinGroupError'))
    } finally {
      setBusy(false)
      // Mientras carga el botón está deshabilitado y pierde el foco.
      focusButton()
    }
  }

  async function leave() {
    setBusy(true)
    setError(null)
    setAnnounce('')
    try {
      await setGroupMembership(groupId, 'leave')
    } catch (err) {
      // 404: el grupo privado ya no es visible, o sea que ya no eres miembro.
      const gone = err instanceof ApiError && err.status === 404
      if (!gone) {
        setError(t('leaveGroupError'))
        setBusy(false)
        return
      }
    }
    if (!isPublic) {
      // La RLS ya no deja leer el grupo: quedarse aquí sería un 404.
      show({ message: t('leftNamed', { name: groupName }), type: 'success' })
      router.push('/groups')
      return
    }
    setBusy(false)
    setConfirming(false)
    setAnnounce(t('leftNamed', { name: groupName }))
    refreshUntil(false)
    focusButton()
  }

  // La región de estado vive fuera del condicional: si naciera con el texto
  // ya puesto (al cerrar la confirmación), el lector de pantalla no lo leería.
  return (
    // Ancho fijo al confirmar: `InlineConfirm` es `w-full` y su contenedor se
    // ajusta al contenido, así que sin él el texto no se parte y se sale.
    <div className={`flex flex-col items-end gap-1 ${confirming ? 'w-[min(20rem,calc(100vw-5rem))]' : ''}`}>
      {confirming ? (
        <InlineConfirm
          title={t('leaveConfirmTitle', { name: groupName })}
          body={isPublic ? t('leaveConfirmBodyPublic') : t('leaveConfirmBodyPrivate')}
          confirmLabel={t('leaveGroup')}
          cancelLabel={t('leaveCancel')}
          loading={busy}
          error={error}
          onConfirm={leave}
          onCancel={() => {
            setConfirming(false)
            setError(null)
            focusButton()
          }}
        />
      ) : (
        <>
          <KButton
            ref={buttonRef}
            variant={isMember ? 'secondary' : 'primary'}
            size="sm"
            loading={busy}
            onClick={() => {
              setAnnounce('')
              if (isMember) setConfirming(true)
              else void join()
            }}
            className="flex-shrink-0"
          >
            {isMember ? t('leaveGroup') : t('joinGroup')}
          </KButton>
          {error && (
            <p role="alert" className="max-w-[min(20rem,calc(100vw-5rem))] text-xs text-right text-accent-danger">
              {error}
            </p>
          )}
        </>
      )}
      <span role="status" className="sr-only">
        {announce}
      </span>
    </div>
  )
}
