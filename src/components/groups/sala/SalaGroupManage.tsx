'use client'

// ============================================================
// KULTURA — «Editar grupo» y «Eliminar grupo» en «Sala» (fase 8.5 G6,
// bandera SALA_GRUPOS). Solo los ve el dueño, en la cabecera del detalle.
//
// - «Editar grupo» abre el diálogo de crear relleno (`SalaCreateGroupDialog`
//   con `group`, se descarga al pulsar). Al guardar, la cabecera cambia al
//   momento (`onSaved`), se anuncia «Cambios guardados.» y el foco vuelve al
//   botón (lo devuelve el diálogo).
// - «Eliminar grupo» (`danger`) con `SalaConfirmDialog`, que nombra el grupo y
//   dice lo que se borra. Al eliminar, a /groups con un aviso; si falla, el
//   error dentro del diálogo. Si ya no existía (404), también a /groups.
// ============================================================

import { useRef, useState } from 'react'
import dynamic from 'next/dynamic'
import { useTranslations } from 'next-intl'
import { useRouter } from '@/i18n/navigation'
import { SalaButton } from '@/components/sala/SalaButton'
import { SalaConfirmDialog } from '@/components/sala/SalaConfirmDialog'
import { useToastContext } from '@/components/ui/ToastProvider'
import { ApiError } from '@/lib/api/client'
import { deleteGroup, type GroupSummary } from '@/lib/groups/client'
import type { SalaEditableGroup } from './SalaCreateGroupDialog'

const SalaCreateGroupDialog = dynamic(
  () => import('./SalaCreateGroupDialog').then((m) => m.SalaCreateGroupDialog),
  { ssr: false }
)

export interface SalaGroupManageProps {
  group: SalaEditableGroup
  onSaved: (group: GroupSummary) => void
}

export function SalaGroupManage({ group, onSaved }: SalaGroupManageProps) {
  const t = useTranslations('groups')
  const tc = useTranslations('common')
  const router = useRouter()
  const { show } = useToastContext()

  const [editing, setEditing] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState<string | null>(null)
  const [announce, setAnnounce] = useState('')
  const deleteRef = useRef<HTMLButtonElement>(null)

  async function confirmDelete() {
    setDeleting(true)
    setDeleteError(null)
    try {
      await deleteGroup(group.id)
    } catch (err) {
      const gone = err instanceof ApiError && err.status === 404
      if (!gone) {
        setDeleteError(t('sala.deleteError'))
        setDeleting(false)
        return
      }
    }
    show({ message: t('sala.deletedNamed', { name: group.name }), type: 'success' })
    router.push('/groups')
  }

  return (
    <div data-sala-group-manage="" className="contents">
      <SalaButton
        variant="secondary"
        aria-haspopup="dialog"
        onClick={() => {
          setAnnounce('')
          setEditing(true)
        }}
      >
        {t('sala.editGroup')}
      </SalaButton>
      <SalaButton
        ref={deleteRef}
        variant="danger"
        aria-haspopup="dialog"
        onClick={() => {
          setAnnounce('')
          setDeleteError(null)
          setConfirming(true)
        }}
      >
        {t('sala.deleteGroup')}
      </SalaButton>
      <p role="status" className="sr-only" data-sala-group-manage-status="">
        {announce}
      </p>

      {editing ? (
        <SalaCreateGroupDialog
          group={group}
          onClose={() => setEditing(false)}
          onSaved={(saved) => {
            setEditing(false)
            onSaved(saved)
            setAnnounce(t('sala.saved'))
            // La pestaña y lo demás del servidor (la cabecera ya ha cambiado).
            router.refresh()
          }}
        />
      ) : null}

      <SalaConfirmDialog
        open={confirming}
        title={t('sala.deleteConfirmTitle', { name: group.name })}
        message={t('sala.deleteConfirmBody')}
        confirmLabel={t('sala.deleteGroup')}
        cancelLabel={tc('cancel')}
        danger
        loading={deleting}
        loadingLabel={t('sala.deleting')}
        error={deleteError}
        finalFocusRef={deleteRef}
        onConfirm={() => void confirmDelete()}
        onCancel={() => {
          if (deleting) return
          setConfirming(false)
          setDeleteError(null)
        }}
      />
    </div>
  )
}
