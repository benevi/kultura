'use client'

// ============================================================
// KULTURA — Ajustes en «Sala» › Eliminar cuenta (fase 8.5 A4, SALA_AJUSTES)
//
// La ayuda de hoy (con o sin días de gracia) y un botón de peligro que abre
// `SalaConfirmDialog`:
//
// - B6: el resumen de lo que se borraría llega después de abrir. El mensaje
//   está en una región viva, así que se anuncia al llegar, y «Sí, eliminar mi
//   cuenta» no se puede pulsar hasta entonces. Si el resumen falla, queda el
//   texto genérico y se puede seguir.
// - B7: con la contraseña vacía dice que falta («Escribe tu contraseña…»), no
//   que es incorrecta, y no llama al servidor. Los errores de la contraseña van
//   en el campo; los demás (sesión antigua, fallo), en el diálogo.
// ============================================================

import { useRef, useState } from 'react'
import { useTranslations } from 'next-intl'
import type { AccountSettings } from '@/hooks/useAccountSettings'
import { SalaButton } from '@/components/sala/SalaButton'
import { SalaConfirmDialog } from '@/components/sala/SalaConfirmDialog'
import { SalaInput } from '@/components/sala/SalaInput'

type Props = { hasPassword: boolean; graceDays: number } & Pick<
  AccountSettings,
  | 'openDeleteModal'
  | 'deleteModalOpen'
  | 'setDeleteModalOpen'
  | 'deletionMessage'
  | 'deletionSummary'
  | 'summaryLoading'
  | 'handleDeleteAccount'
  | 'deleting'
  | 'deleteError'
  | 'deletePasswordError'
  | 'deletePassword'
  | 'setDeletePassword'
>

export function SalaDeleteSection({
  hasPassword,
  graceDays,
  openDeleteModal,
  deleteModalOpen,
  setDeleteModalOpen,
  deletionMessage,
  deletionSummary,
  summaryLoading,
  handleDeleteAccount,
  deleting,
  deleteError,
  deletePasswordError,
  deletePassword,
  setDeletePassword,
}: Props) {
  const t = useTranslations('settings')
  const tAuth = useTranslations('auth')
  const opener = useRef<HTMLButtonElement>(null)
  const passwordRef = useRef<HTMLInputElement>(null)
  // B7: vacía se dice aquí, sin preguntar al servidor.
  const [missing, setMissing] = useState(false)

  function open() {
    setMissing(false)
    void openDeleteModal()
  }

  function confirm() {
    if (hasPassword && deletePassword.trim() === '') {
      setMissing(true)
      passwordRef.current?.focus()
      return
    }
    setMissing(false)
    void handleDeleteAccount()
  }

  const passwordError = missing
    ? t('deletePasswordMissing')
    : deletePasswordError && deleteError
      ? deleteError
      : undefined
  // El de la contraseña ya se dice en su campo: en el diálogo, solo los demás.
  const dialogError = deletePasswordError ? null : deleteError

  return (
    <div className="flex flex-col items-start gap-3">
      <p className="sala-type-small text-sala-ink-secondary">
        {graceDays > 0 ? t('deleteAccountHintGrace', { days: graceDays }) : t('deleteAccountHint')}
      </p>
      <SalaButton ref={opener} variant="danger" onClick={open}>
        {t('deleteAccount')}
      </SalaButton>

      <SalaConfirmDialog
        open={deleteModalOpen}
        title={t('deleteAccountConfirmTitle')}
        message={
          <span role="status" data-sala-settings-delete-summary="">
            {deletionMessage(deletionSummary)}
          </span>
        }
        confirmLabel={t('deleteAccountConfirmButton')}
        cancelLabel={t('deleteAccountCancel')}
        onConfirm={confirm}
        onCancel={() => setDeleteModalOpen(false)}
        danger
        loading={deleting}
        loadingLabel={t('sala.deleting')}
        confirmDisabled={summaryLoading}
        finalFocusRef={opener}
        error={dialogError}
      >
        {hasPassword ? (
          <SalaInput
            ref={passwordRef}
            type="password"
            autoComplete="current-password"
            label={t('deletePasswordLabel')}
            revealLabel={tAuth('showPasswordLabel')}
            value={deletePassword}
            onChange={(e) => {
              setDeletePassword(e.target.value)
              if (missing && e.target.value.trim() !== '') setMissing(false)
            }}
            error={passwordError}
            disabled={deleting}
          />
        ) : null}
      </SalaConfirmDialog>
    </div>
  )
}
