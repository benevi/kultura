import { useTranslations } from 'next-intl'
import { ConfirmModal } from '@/components/ui/ConfirmModal'

interface DeleteListDialogProps {
  isOpen: boolean
  name: string
  deleting: boolean
  onConfirm: () => void
  onCancel: () => void
}

/** Confirmación de borrar la lista. */
export function DeleteListDialog({ isOpen, name, deleting, onConfirm, onCancel }: DeleteListDialogProps) {
  const t = useTranslations('lists')
  const tc = useTranslations('common')

  return (
    <ConfirmModal
      isOpen={isOpen}
      title={t('deleteListTitle', { name })}
      message={t('deleteListConfirm')}
      confirmLabel={tc('confirm')}
      cancelLabel={tc('cancel')}
      isDestructive
      loading={deleting}
      onConfirm={onConfirm}
      onCancel={onCancel}
    />
  )
}
