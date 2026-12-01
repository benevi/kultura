'use client'

// ============================================================
// KULTURA — «Crear grupo» en «Sala» (fase 8.5 G1, bandera SALA_GRUPOS)
// Lo mismo que `CreateGroupForm` (nombre, descripción, icono y visibilidad)
// en un `SalaDialog`, con los arreglos de la auditoría:
//
// - El nombre con etiqueta a la vista y su regla en la ayuda («Entre 2 y 60
//   caracteres»); se valida antes de enviar (B11: con una letra el servidor
//   decía «Reintenta»). El error va en el campo (anunciado) y el foco vuelve a él.
// - La descripción, con su contador (200).
// - El icono, con `SalaIconPicker` (el mismo de Ajustes).
// - La visibilidad, con radios (`SalaRadioGroup`) y la explicación de cada uno.
// - «Cancelar» primero y «Crear grupo» al final, como en todos los diálogos
//   de «Sala» (B10: el cancelar se llamaba «✕»). El error del alta, dentro.
//
// Con `group` es «Editar grupo» (fase 8.5 G6): el mismo formulario relleno,
// «Guardar cambios» y `PATCH /api/groups/[id]`. Un nombre o una descripción
// viejos más largos que el tope de hoy lo dicen en su campo.
//
// Solo lo cargan `SalaGroups` al pulsar «Crear grupo» y `SalaGroupManage` al
// pulsar «Editar grupo» (`next/dynamic`).
// ============================================================

import { useId, useRef, useState } from 'react'
import { useTranslations } from 'next-intl'
import { SalaDialog } from '@/components/sala/SalaDialog'
import { SalaButton } from '@/components/sala/SalaButton'
import { SalaIconPicker } from '@/components/sala/SalaIconPicker'
import { SalaInput } from '@/components/sala/SalaInput'
import { SalaRadio, SalaRadioGroup } from '@/components/sala/SalaRadioGroup'
import { SalaTextarea } from '@/components/sala/SalaTextarea'
import { createGroup, updateGroup, type GroupSummary } from '@/lib/groups/client'
import { createLogger } from '@/lib/logger'

const log = createLogger('SalaCreateGroupDialog')

/** Lo mismo que pide la API (`groupCreateSchema`). */
export const GROUP_NAME_MIN = 2
export const GROUP_NAME_MAX = 60
export const GROUP_DESCRIPTION_MAX = 200

type Visibility = 'public' | 'private'

/** El grupo que se edita (G6). */
export interface SalaEditableGroup {
  id: string
  name: string
  description: string | null
  icon: string | null
  isPublic: boolean
}

export function SalaCreateGroupDialog({
  onClose,
  onCreated,
  group,
  onSaved,
}: {
  onClose: () => void
  /** Al crear (sin `group`). */
  onCreated?: (group: GroupSummary) => void
  /** Con `group`, se edita en vez de crear (G6). */
  group?: SalaEditableGroup
  onSaved?: (group: GroupSummary) => void
}) {
  const t = useTranslations('groups')
  const tf = useTranslations('friends')
  const tc = useTranslations('common')
  const td = useTranslations('diary')
  const tAuth = useTranslations('auth')
  const formId = useId()
  const nameRef = useRef<HTMLInputElement>(null)
  const descriptionRef = useRef<HTMLTextAreaElement>(null)
  const editing = group !== undefined

  const [name, setName] = useState(group?.name ?? '')
  const [description, setDescription] = useState(group?.description ?? '')
  const [icon, setIcon] = useState<string | null>(group?.icon ?? null)
  const [visibility, setVisibility] = useState<Visibility>(group && !group.isPublic ? 'private' : 'public')
  const [nameError, setNameError] = useState('')
  const [descriptionError, setDescriptionError] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (loading) return
    const trimmed = name.trim()
    const text = description.trim()
    const nameProblem =
      trimmed.length < GROUP_NAME_MIN
        ? trimmed
          ? t('sala.nameTooShort')
          : t('sala.nameRequired')
        : trimmed.length > GROUP_NAME_MAX
          ? t('sala.nameTooLong')
          : ''
    const descriptionProblem = text.length > GROUP_DESCRIPTION_MAX ? t('sala.descriptionTooLong') : ''
    setNameError(nameProblem)
    setDescriptionError(descriptionProblem)
    if (nameProblem || descriptionProblem) {
      ;(nameProblem ? nameRef : descriptionRef).current?.focus()
      return
    }
    setError(null)
    setLoading(true)
    try {
      if (group) {
        const saved = await updateGroup(group.id, {
          name: trimmed,
          description: text,
          is_public: visibility === 'public',
          icon,
        })
        onSaved?.(saved)
      } else {
        const created = await createGroup({
          name: trimmed,
          description: text || undefined,
          is_public: visibility === 'public',
          icon,
        })
        onCreated?.(created)
      }
    } catch (err) {
      log.error(editing ? 'Update group failed' : 'Create group failed', { err })
      setError(editing ? t('sala.editError') : tf('groupError'))
      setLoading(false)
    }
  }

  return (
    <SalaDialog
      open
      onClose={onClose}
      variant="sheet"
      title={editing ? t('sala.editGroup') : t('sala.createTitle')}
      dismissible={!loading}
      initialFocusRef={nameRef}
      error={error}
      closeLabel={tc('close')}
      footer={
        <>
          <SalaButton type="button" variant="quiet" onClick={onClose} disabled={loading}>
            {tc('cancel')}
          </SalaButton>
          <SalaButton
            type="submit"
            form={formId}
            variant="primary"
            loading={loading}
            loadingLabel={editing ? t('sala.saving') : t('sala.creating')}
          >
            {editing ? t('sala.save') : tf('createGroup')}
          </SalaButton>
        </>
      }
    >
      {/* `noValidate`: los errores los dicen los campos, no el globo del navegador. */}
      <form id={formId} onSubmit={submit} noValidate className="flex flex-col gap-6" data-sala-create-group="">
        <SalaInput
          ref={nameRef}
          label={tf('groupName')}
          hint={t('sala.nameHint')}
          value={name}
          onChange={(e) => {
            setName(e.target.value)
            const length = e.target.value.trim().length
            if (nameError && length >= GROUP_NAME_MIN && length <= GROUP_NAME_MAX) setNameError('')
          }}
          placeholder={tf('groupNamePlaceholder')}
          error={nameError || undefined}
          maxLength={GROUP_NAME_MAX}
          aria-required="true"
          autoComplete="off"
        />

        <SalaTextarea
          ref={descriptionRef}
          label={tf('groupDescription')}
          value={description}
          error={descriptionError || undefined}
          onChange={(e) => {
            setDescription(e.target.value)
            if (descriptionError && e.target.value.trim().length <= GROUP_DESCRIPTION_MAX) setDescriptionError('')
          }}
          maxLength={GROUP_DESCRIPTION_MAX}
          rows={3}
          placeholder={tf('groupDescPlaceholder')}
          counter={(count, max) => td('chars', { count, max })}
        />

        <SalaIconPicker
          legend={t('groupIcon')}
          name="sala-group-icon"
          value={icon}
          onChange={setIcon}
          noneLabel={t('groupIconNone')}
          iconLabel={(key) => tAuth(`characters.${key}`)}
        />

        <SalaRadioGroup
          legend={t('visibility')}
          name="sala-group-visibility"
          value={visibility}
          onChange={(v) => setVisibility(v as Visibility)}
        >
          <SalaRadio value="public" label={t('public')} hint={t('sala.publicHint')} />
          <SalaRadio value="private" label={t('private')} hint={t('privateHint')} />
        </SalaRadioGroup>
      </form>
    </SalaDialog>
  )
}
