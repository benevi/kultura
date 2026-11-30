'use client'

// ============================================================
// KULTURA — Ajustes en «Sala» › Perfil (fase 8.5 A1, bandera SALA_AJUSTES)
//
// El formulario del perfil con su propio «Guardar perfil» ([P3]): nombre, bio,
// color y personaje. Lo demás de Ajustes se guarda al momento y ya no viaja
// con este botón (antes «Guardar cambios» mandaba también el idioma y la
// visibilidad: B2 y B5).
//
// - Solo se envía lo que cambió respecto a lo último guardado (no a lo que
//   había al abrir): guardar dos veces seguidas no repite el nombre.
// - Cambiar el nombre pide confirmar «Cambiar a @nuevo» ([P4], B8): quien
//   pinta el diálogo mira `pendingRename`.
// - Errores del servidor (nombre cogido o reservado, bio larga) van a su
//   campo, con foco y aviso del `SalaForm` (`formHandle`).
// - El resultado se queda en la sección (`notice`), no en un toast (B9).
// ============================================================

import { useCallback, useRef, useState } from 'react'
import { useTranslations } from 'next-intl'
import { useRouter } from 'next/navigation'
import { ApiError } from '@/lib/api/client'
import { USERNAME_REGEX, isReservedUsername } from '@/lib/account/identity'
import { isValidAvatarColor, type AvatarColorName } from '@/lib/constants/avatarColors'
import { updateSettings, type SettingsPatch } from '@/lib/settings/client'
import type { SalaFormHandle } from '@/components/sala/SalaForm'
import { BIO_MAX_LENGTH, SETTINGS_ERRORS } from '@/lib/settings/errors'

export interface SalaProfileValues {
  username: string
  bio: string
  avatarColor: AvatarColorName
  avatarIcon: string | null
}

export interface SalaProfileInit {
  initialUsername: string
  initialBio: string | null
  initialAvatarColor: string
  initialAvatarIcon: string | null
}

export interface SalaProfileErrors {
  username?: string
  bio?: string
}

export type SalaProfileNotice = { type: 'success' | 'error' | 'info'; message: string } | null

/** Lo que cambió entre lo guardado y lo de ahora, con la forma del `PATCH`. */
export function profilePatch(saved: SalaProfileValues, now: SalaProfileValues): SettingsPatch {
  const patch: SettingsPatch = {}
  if (now.username !== saved.username) patch.username = now.username
  // Vacía o solo espacios = sin bio (`null`), como hace la API.
  const bio = now.bio.trim()
  if (bio !== saved.bio.trim()) patch.bio = bio || null
  if (now.avatarColor !== saved.avatarColor) patch.avatar_color = now.avatarColor
  // Solo si se tocó: sin su migración, mandarlo haría fallar todo el guardado.
  if (now.avatarIcon !== saved.avatarIcon) patch.avatar_icon = now.avatarIcon
  return patch
}

export function useSalaProfileForm({ initialUsername, initialBio, initialAvatarColor, initialAvatarIcon }: SalaProfileInit) {
  const t = useTranslations('settings')
  const router = useRouter()

  const [saved, setSaved] = useState<SalaProfileValues>(() => ({
    username: initialUsername,
    bio: initialBio ?? '',
    avatarColor: isValidAvatarColor(initialAvatarColor) ? initialAvatarColor : 'blue',
    avatarIcon: initialAvatarIcon,
  }))
  const [values, setValues] = useState<SalaProfileValues>(saved)
  const [errors, setErrors] = useState<SalaProfileErrors>({})
  const [saving, setSaving] = useState(false)
  const [notice, setNotice] = useState<SalaProfileNotice>(null)
  /** Nombre nuevo a la espera de «Cambiar a @nuevo». */
  const [pendingRename, setPendingRename] = useState<string | null>(null)
  /** El `handle` del `SalaForm` de la pantalla: foco y aviso para los errores del servidor. */
  const formHandle = useRef<SalaFormHandle>(null)

  const patch = profilePatch(saved, values)
  const dirty = Object.keys(patch).length > 0

  const validate = useCallback(
    (v: SalaProfileValues): SalaProfileErrors => {
      const out: SalaProfileErrors = {}
      if (!USERNAME_REGEX.test(v.username)) out.username = t('errorInvalidUsername')
      // El nombre que ya tiene no se revalida (puede ser anterior a la lista).
      else if (v.username !== saved.username && isReservedUsername(v.username)) out.username = t('errorUsernameReserved')
      if (v.bio.trim().length > BIO_MAX_LENGTH) out.bio = t('bioTooLong', { max: BIO_MAX_LENGTH })
      return out
    },
    [saved.username, t]
  )

  function set<K extends keyof SalaProfileValues>(key: K, value: SalaProfileValues[K]) {
    const next = { ...values, [key]: value }
    setValues(next)
    setNotice(null)
    // Con un error a la vista, se revalida al escribir (y se quita al corregir).
    if (key === 'username' && errors.username) setErrors((e) => ({ ...e, username: validate(next).username }))
    if (key === 'bio' && errors.bio) setErrors((e) => ({ ...e, bio: validate(next).bio }))
  }

  async function save() {
    const body = profilePatch(saved, values)
    setSaving(true)
    setNotice(null)
    try {
      await updateSettings(body)
      setSaved({ ...values, bio: values.bio.trim() })
      setValues((v) => ({ ...v, bio: v.bio.trim() }))
      setNotice({ type: 'success', message: t('sala.profileSaved') })
      // El avatar de la cabecera lo pinta el servidor.
      router.refresh()
    } catch (err) {
      if (err instanceof ApiError && err.code === 'conflict') {
        setErrors({
          username:
            err.message === SETTINGS_ERRORS.usernameReserved ? t('errorUsernameReserved') : t('errorUsernameExists'),
        })
        formHandle.current?.reportErrors()
      } else if (err instanceof ApiError && err.code === 'invalid_input' && err.field === 'bio') {
        setErrors({ bio: t('bioTooLong', { max: BIO_MAX_LENGTH }) })
        formHandle.current?.reportErrors()
      } else {
        setNotice({ type: 'error', message: t('errorSave') })
      }
    } finally {
      setSaving(false)
    }
  }

  /** «Guardar perfil»: valida, pide confirmar el nombre nuevo o guarda. */
  function submit(e?: React.FormEvent) {
    e?.preventDefault()
    if (saving) return
    const found = validate(values)
    setErrors(found)
    if (found.username || found.bio) return
    if (!dirty) {
      setNotice({ type: 'info', message: t('sala.noChanges') })
      return
    }
    if (values.username !== saved.username) {
      setPendingRename(values.username)
      return
    }
    void save()
  }

  function confirmRename() {
    setPendingRename(null)
    void save()
  }

  function cancelRename() {
    setPendingRename(null)
  }

  return {
    values,
    saved,
    errors,
    saving,
    notice,
    dirty,
    pendingRename,
    formHandle,
    setUsername: (v: string) => set('username', v),
    setBio: (v: string) => set('bio', v),
    setAvatarColor: (v: AvatarColorName) => set('avatarColor', v),
    setAvatarIcon: (v: string | null) => set('avatarIcon', v),
    submit,
    confirmRename,
    cancelRename,
  }
}
