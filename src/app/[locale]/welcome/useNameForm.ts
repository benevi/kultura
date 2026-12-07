import { useRef, useState } from 'react'
import { useTranslations } from 'next-intl'
import { ApiError } from '@/lib/api/client'
import { updateSettings, type SettingsPatch } from '@/lib/settings/client'
import { SETTINGS_ERRORS } from '@/lib/settings/errors'
import { localUsernameError } from './welcome-steps'

interface UseNameFormOptions {
  currentUsername: string
  /** Personaje que ya tiene la cuenta (o `null`: iniciales). */
  currentAvatarIcon?: string | null
  suggestChange: boolean
  needsTerms: boolean
  /** Avanza al paso siguiente cuando el nombre (y la casilla) quedan guardados. */
  onDone: () => void
  /**
   * El nombre es el último paso: no se guarda aquí, sino junto con el final
   * del onboarding (`onDone` termina), en una sola petición.
   */
  deferSave?: boolean
}

/**
 * Paso "nombre": nombre público, personaje (Q12) y, si entró con Google, la
 * casilla de edad y términos.
 */
export function useNameForm({ currentUsername, currentAvatarIcon = null, suggestChange, needsTerms, onDone, deferSave = false }: UseNameFormOptions) {
  const t = useTranslations('onboarding')
  const tAuth = useTranslations('auth')

  const [username, setUsername] = useState(suggestChange ? '' : currentUsername)
  const [savedUsername, setSavedUsername] = useState(currentUsername)
  const [avatarIcon, setAvatarIcon] = useState<string | null>(currentAvatarIcon)
  const [savedAvatarIcon, setSavedAvatarIcon] = useState<string | null>(currentAvatarIcon)
  const [usernameError, setUsernameError] = useState('')
  const [termsPending, setTermsPending] = useState(needsTerms)
  const [termsChecked, setTermsChecked] = useState(false)
  const [termsError, setTermsError] = useState('')
  const [saving, setSaving] = useState(false)
  const [nameFailed, setNameFailed] = useState('')
  const usernameRef = useRef<HTMLInputElement>(null)
  const termsRef = useRef<HTMLInputElement>(null)

  /** Escribir en el campo borra el error que hubiera. */
  function changeUsername(value: string) {
    setUsername(value)
    if (usernameError) setUsernameError('')
  }

  /** Marcar la casilla borra su error. */
  function changeTerms(checked: boolean) {
    setTermsChecked(checked)
    if (checked) setTermsError('')
  }

  /**
   * SEG-7: la casilla de edad y términos sigue pendiente (no marcada, o el
   * servidor no tiene la aceptación). Pone el error y, si se pide, lleva el
   * foco a la casilla en cuanto esté pintada.
   */
  function requireTerms({ focus }: { focus: boolean }) {
    setTermsPending(true)
    setTermsError(tAuth('termsRequired'))
    // Dos fotogramas: quien llama puede estar cambiando de paso a la vez y la
    // casilla aún no estar pintada en el primero.
    if (focus) requestAnimationFrame(() => requestAnimationFrame(() => termsRef.current?.focus()))
  }

  /**
   * Lo que hay que guardar del paso (nombre cambiado y personaje), o `null`
   * si el nombre escrito no vale (con su error ya puesto). Lo usa también
   * «Saltar» (A12): lo escrito no se pierde sin avisar.
   */
  function collect(): SettingsPatch | null {
    const value = username.trim()
    const changed = value !== '' && value !== savedUsername
    const localError = localUsernameError(value, changed)
    if (localError) {
      setUsernameError(t(localError))
      return null
    }
    const patch: SettingsPatch = {}
    if (changed) patch.username = value
    if (avatarIcon !== savedAvatarIcon) patch.avatar_icon = avatarIcon
    return patch
  }

  /** Lo de `collect()` ya está guardado. */
  function markSaved(patch: SettingsPatch) {
    if (patch.username !== undefined) setSavedUsername(patch.username)
    if (patch.avatar_icon !== undefined) setSavedAvatarIcon(patch.avatar_icon)
  }

  /** Foco al campo del nombre en cuanto esté pintado (puede venir de otro paso). */
  function focusUsername() {
    requestAnimationFrame(() => requestAnimationFrame(() => usernameRef.current?.focus()))
  }

  /** Errores del servidor que son del nombre: al campo. `false` si no lo es. */
  function nameServerError(err: unknown): boolean {
    if (err instanceof ApiError && err.code === 'conflict' && err.message !== SETTINGS_ERRORS.termsRequired) {
      setUsernameError(err.message === SETTINGS_ERRORS.usernameReserved ? t('nameReserved') : t('nameTaken'))
      return true
    }
    if (err instanceof ApiError && err.code === 'invalid_input') {
      setUsernameError(t('nameInvalid'))
      return true
    }
    return false
  }

  async function submitName(e: React.FormEvent) {
    e.preventDefault()
    const termsErr = termsPending && !termsChecked ? tAuth('termsRequired') : ''
    setTermsError(termsErr)
    setNameFailed('')
    const body = collect()
    if (!body) return usernameRef.current?.focus()
    // Tras pintar el error: la casilla ya lleva aria-invalid y su descripción
    // cuando recibe el foco (el lector no lo oye a medias).
    if (termsErr) return void requestAnimationFrame(() => termsRef.current?.focus())

    // Último paso: se guarda todo junto al terminar.
    if (deferSave) return onDone()

    if (termsPending) body.accept_terms = true
    if (Object.keys(body).length === 0) return onDone()

    setSaving(true)
    try {
      await updateSettings(body)
      markSaved(body)
      setTermsPending(false)
      onDone()
    } catch (err) {
      if (nameServerError(err)) usernameRef.current?.focus()
      else setNameFailed(t('saveError'))
    } finally {
      setSaving(false)
    }
  }

  return {
    username,
    changeUsername,
    savedUsername,
    avatarIcon,
    changeAvatarIcon: setAvatarIcon,
    collect,
    markSaved,
    focusUsername,
    nameServerError,
    usernameError,
    termsPending,
    termsChecked,
    changeTerms,
    termsError,
    requireTerms,
    saving,
    nameFailed,
    usernameRef,
    termsRef,
    submitName,
  }
}

export type NameForm = ReturnType<typeof useNameForm>
