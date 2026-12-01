'use client'

// ============================================================
// KULTURA — Ajustes en «Sala» › Perfil (fase 8.5 A1, bandera SALA_AJUSTES)
//
// Nombre, bio, color y personaje con su propio «Guardar perfil» al final de
// la sección ([P3]); la lógica, en `useSalaProfileForm`.
//
// - Nombre: las reglas y lo de los enlaces van siempre en la ayuda ([P4]); al
//   cambiarlo, «¿Cambiar a @nuevo?» antes de guardar (B8).
// - Color y personaje: radios nativos (una parada de Tab, flechas, Espacio)
//   con un cuadro de 48 px, borde de tinta y una marca en el elegido; el
//   color no es lo único que lo dice (WCAG 1.4.1). Con colores forzados, el
//   radio del sistema.
// - El resultado se queda en la sección, en una región que ya estaba (B9).
// ============================================================

import { useRef } from 'react'
import { useTranslations } from 'next-intl'
import { AVATAR_COLORS } from '@/lib/constants/avatarColors'
import { BIO_MAX_LENGTH } from '@/lib/settings/errors'
import { SalaButton } from '@/components/sala/SalaButton'
import { SalaConfirmDialog } from '@/components/sala/SalaConfirmDialog'
import { SalaForm } from '@/components/sala/SalaForm'
import { SalaInput } from '@/components/sala/SalaInput'
import { SalaNotice } from '@/components/sala/SalaNotice'
import { SalaTextarea } from '@/components/sala/SalaTextarea'
import { SalaChoiceCheck, SalaIconPicker, SALA_CHOICE_BOX, SALA_CHOICE_MARK } from '@/components/sala/SalaIconPicker'
import type { useSalaProfileForm } from './useSalaProfileForm'

type ProfileForm = ReturnType<typeof useSalaProfileForm>

// El cuadro y la marca de cada opción son los de `SalaIconPicker` (G1): el
// color y el personaje se ven igual.
const CUADRO = SALA_CHOICE_BOX
const MARCA = SALA_CHOICE_MARK
const Check = SalaChoiceCheck

export function SalaProfileSection({ form }: { form: ProfileForm }) {
  const t = useTranslations('settings')
  const saveRef = useRef<HTMLButtonElement>(null)

  const counter = (count: number, max: number) => t('bioCount', { count, max })

  return (
    <>
      <SalaForm
        handle={form.formHandle}
        onSubmit={form.submit}
        errorSummary={(count) => t('sala.formErrors', { count })}
        className="flex flex-col gap-6"
        data-sala-profile-form=""
      >
        <SalaInput
          id="sala-username"
          label={t('username')}
          value={form.values.username}
          onChange={(e) => form.setUsername(e.target.value)}
          hint={
            <>
              {t('sala.usernameHint')} {t('sala.usernameLinks')}
            </>
          }
          error={form.errors.username}
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          maxLength={20}
          aria-required="true"
          fieldClassName="max-w-[24rem]"
        />

        <SalaTextarea
          id="sala-bio"
          label={t('bio')}
          hint={t('bioHint')}
          value={form.values.bio}
          onChange={(e) => form.setBio(e.target.value)}
          error={form.errors.bio}
          maxLength={BIO_MAX_LENGTH}
          rows={3}
          counter={counter}
        />

        <fieldset className="m-0 min-w-0 border-0 p-0">
          <legend className="mb-3 p-0 sala-type-label">{t('sala.avatarColor')}</legend>
          <div className="flex flex-wrap gap-2">
            {AVATAR_COLORS.map((color) => (
              <label key={color.name} className="relative inline-flex" title={t(`avatarColors.${color.name}`)}>
                <input
                  type="radio"
                  name="sala-avatar-color"
                  value={color.name}
                  checked={form.values.avatarColor === color.name}
                  onChange={() => form.setAvatarColor(color.name)}
                  className={CUADRO}
                  style={{ backgroundColor: color.value }}
                />
                <span className={MARCA}>
                  <span>
                    <Check />
                  </span>
                </span>
                <span className="sr-only">{t(`avatarColors.${color.name}`)}</span>
              </label>
            ))}
          </div>
        </fieldset>

        <SalaIconPicker
          legend={t('avatarIcon')}
          name="sala-avatar-icon"
          value={form.values.avatarIcon ?? null}
          onChange={form.setAvatarIcon}
          noneLabel={t('avatarIconNone')}
          iconLabel={(key) => t(`avatarIcons.${key}`)}
        />

        {/* Siempre montada: lo que llega después se anuncia (B9). */}
        <div role="status" data-sala-settings-notice="profile">
          {form.notice ? (
            <SalaNotice tone={form.notice.type} live="off">
              {form.notice.message}
            </SalaNotice>
          ) : null}
        </div>

        <div>
          <SalaButton
            ref={saveRef}
            type="submit"
            variant="primary"
            loading={form.saving}
            loadingLabel={t('sala.savingProfile')}
          >
            {t('sala.saveProfile')}
          </SalaButton>
        </div>
      </SalaForm>

      <SalaConfirmDialog
        open={form.pendingRename !== null}
        title={t('sala.renameTitle', { username: form.pendingRename ?? '' })}
        message={t('sala.renameMessage', { current: form.saved.username })}
        confirmLabel={t('sala.renameConfirm', { username: form.pendingRename ?? '' })}
        cancelLabel={t('sala.renameCancel', { current: form.saved.username })}
        onConfirm={form.confirmRename}
        onCancel={form.cancelRename}
        finalFocusRef={saveRef}
      />
    </>
  )
}
