'use client'

// ============================================================
// KULTURA — «Unirse» / «Salir del grupo» en «Sala» (fase 8.5 G3)
// Lo mismo que `JoinGroupButton` (G0c y G0d: acción explícita, refresco con
// reintento) con las piezas de «Sala»:
//
// - Un solo botón que cambia de texto: tras unirse o salir de un público, el
//   foco sigue en él.
// - Salir pide confirmación en un `SalaConfirmDialog` (el foco empieza en
//   «Cancelar»); en un privado dice que para volver hará falta otra
//   invitación. Si falla, el error se ve dentro del diálogo.
// - Al salir de un privado la página deja de existir para ti: aviso y a
//   `/groups`.
// - Mientras carga, el botón conserva su texto y anuncia «Cargando…» (B20).
// - El resultado se anuncia en un `status`; un error, en un `alert`. Los dos
//   existen desde el principio.
// ============================================================

import { useEffect, useRef, useState } from 'react'
import { useTranslations } from 'next-intl'
import { useRouter } from '@/i18n/navigation'
import { SalaButton } from '@/components/sala/SalaButton'
import { SalaConfirmDialog } from '@/components/sala/SalaConfirmDialog'
import { useToastContext } from '@/components/ui/ToastProvider'
import { ApiError } from '@/lib/api/client'
import { setGroupMembership } from '@/lib/groups/client'
import { GROUP_ERRORS } from '@/lib/groups/errors'

const REFRESH_RETRY_MS = 1500
const REFRESH_RETRIES = 3

export interface SalaGroupMembershipProps {
  groupId: string
  groupName: string
  isMember: boolean
  isPublic: boolean
}

export function SalaGroupMembership({ groupId, groupName, isMember, isPublic }: SalaGroupMembershipProps) {
  const t = useTranslations('groups')
  const tc = useTranslations('common')
  const router = useRouter()
  const { show } = useToastContext()
  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [leaveError, setLeaveError] = useState<string | null>(null)
  const [announce, setAnnounce] = useState('')
  const buttonRef = useRef<HTMLButtonElement>(null)
  const memberNow = useRef(isMember)
  const retry = useRef<ReturnType<typeof setInterval> | null>(null)

  useEffect(() => {
    memberNow.current = isMember
  }, [isMember])

  useEffect(() => () => {
    if (retry.current) clearInterval(retry.current)
  }, [])

  /** Refresca hasta que el servidor diga `expected` (G0d: a veces Next no pinta el primero). */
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

  async function join() {
    setBusy(true)
    setError(null)
    setAnnounce('')
    try {
      await setGroupMembership(groupId, 'join')
      setAnnounce(t('joinedNamed', { name: groupName }))
      refreshUntil(true)
    } catch (err) {
      const notAllowed = err instanceof ApiError && err.message === GROUP_ERRORS.joinNotAllowed
      setError(notAllowed ? t('joinNotAllowed') : t('joinGroupError'))
    } finally {
      setBusy(false)
    }
  }

  async function leave() {
    setBusy(true)
    setLeaveError(null)
    setAnnounce('')
    try {
      await setGroupMembership(groupId, 'leave')
    } catch (err) {
      // 404: el privado ya no se ve, o sea que ya no eres miembro.
      const gone = err instanceof ApiError && err.status === 404
      if (!gone) {
        setLeaveError(t('leaveGroupError'))
        setBusy(false)
        return
      }
    }
    if (!isPublic) {
      show({ message: t('leftNamed', { name: groupName }), type: 'success' })
      router.push('/groups')
      return
    }
    setBusy(false)
    setConfirming(false)
    setAnnounce(t('leftNamed', { name: groupName }))
    refreshUntil(false)
  }

  return (
    <div className="flex flex-col items-start gap-2" data-sala-group-membership="">
      <SalaButton
        ref={buttonRef}
        variant={isMember ? 'secondary' : 'primary'}
        loading={busy && !confirming}
        loadingLabel={tc('loading')}
        onClick={() => {
          setAnnounce('')
          setError(null)
          if (isMember) {
            setLeaveError(null)
            setConfirming(true)
          } else void join()
        }}
      >
        {isMember ? t('leaveGroup') : t('joinGroup')}
      </SalaButton>
      <p role="alert" className="max-w-prose sala-type-small text-sala-danger empty:hidden">
        {error ?? ''}
      </p>
      <p role="status" className="sr-only">
        {announce}
      </p>
      <SalaConfirmDialog
        open={confirming}
        title={t('leaveConfirmTitle', { name: groupName })}
        message={isPublic ? t('leaveConfirmBodyPublic') : t('leaveConfirmBodyPrivate')}
        confirmLabel={t('leaveGroup')}
        cancelLabel={t('leaveCancel')}
        danger
        loading={busy}
        loadingLabel={tc('loading')}
        error={leaveError}
        finalFocusRef={buttonRef}
        onConfirm={() => void leave()}
        onCancel={() => {
          setConfirming(false)
          setLeaveError(null)
        }}
      />
    </div>
  )
}
