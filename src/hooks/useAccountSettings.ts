import { useRef, useState } from 'react'
import { useTranslations, useLocale } from 'next-intl'
import { useRouter, usePathname } from 'next/navigation'
import { useToastContext } from '@/components/ui/ToastProvider'
import { isValidAvatarColor } from '@/lib/constants/avatarColors'
import { saveRatingScale } from '@/lib/library/actions'
import { WEEKLY_EMAIL_CONSENT_VERSION } from '@/lib/email/consent'
import { unsubscribeCurrentDevice, usePushSettings } from '@/lib/push/client'
import { clearAllProgress } from '@/lib/import/import-storage'
import { isRatingScale, type RatingScale } from '@/types/library'
import type { AvatarColorName } from '@/lib/constants/avatarColors'
import { createClient } from '@/lib/supabase/client'
import { getAuthErrorKeyFromError } from '@/lib/utils/auth-errors'
import { USERNAME_REGEX, isReservedUsername, type LibraryVisibility } from '@/lib/account/identity'
import { ApiError, apiFetch } from '@/lib/api/client'
import { EMAIL_PREFERENCE_ERRORS, type EmailPreferenceResult } from '@/lib/api/contracts/email'
import { ACCOUNT_ERRORS } from '@/lib/account/errors'
import { updateSettings } from '@/lib/settings/client'
import { BIO_MAX_LENGTH, SETTINGS_ERRORS } from '@/lib/settings/errors'
import {
  cancelAccountDeletion,
  deleteAccount,
  fetchDeletionSummary,
  importKulturaExport,
  type DeletionSummary,
} from '@/lib/account/client'

// KULTURA — Lógica de Ajustes de cuenta (rescate F0, §7.3).
//
// Sacada tal cual de `app/[locale]/(app)/settings/SettingsForm.tsx` para que la
// UI v2 la reutilice: identidad (nombre, color, personaje, idioma, quién ve la
// biblioteca, bio), escala de notas, correo semanal, cambio de correo, exportar e
// importar, borrado de cuenta y avisos push. El componente solo pinta.

/** Valores iniciales de Ajustes (los mismos que recibe `SettingsForm`). */
export interface AccountSettingsInit {
  initialUsername: string
  /** Bio pública (fase 8.5 A0): se edita aquí; el perfil en «Sala» manda a Ajustes. */
  initialBio?: string | null
  initialAvatarColor: string
  initialAvatarIcon: string | null
  initialLocale: string | null
  userEmail: string
  isDemo: boolean
  initialLibraryVisibility: LibraryVisibility | null
  deletionRequestedAt: string | null
  initialRatingScale: RatingScale | null
  initialWeeklyEmail: { weekly: boolean; consentedAt: string | null; pending?: boolean } | null
  /**
   * Fase 8.5 A1 (B9): a dónde va el resultado de guardar, exportar, importar y
   * cancelar el borrado. Sin ella, al toast de siempre; con ella («Sala»), a
   * un aviso dentro de su sección, que no se va solo.
   */
  notify?: (notice: SettingsNotice) => void
}

/** Un resultado para enseñar en su sección (`notify`). */
export interface SettingsNotice {
  area: 'profile' | 'data' | 'deletion'
  message: string
  type: 'success' | 'error'
}

/** Resumen de GET /api/account para el modal de borrado. */
export type { DeletionSummary }

/** Estado y acciones de Ajustes; cada sección toma solo lo suyo con `Pick`. */
export type AccountSettings = ReturnType<typeof useAccountSettings>

type WeeklyErrorState = 'cooldown' | 'dailyLimit' | 'busy' | 'unconfirmed' | 'sendFailed' | 'error' | 'stale'

/** Motivo de un error de /api/email/preferences → estado del interruptor. */
function weeklyErrorState(err: unknown): WeeklyErrorState {
  if (!(err instanceof ApiError)) return 'error'
  switch (err.message) {
    case EMAIL_PREFERENCE_ERRORS.staleConsent: return 'stale'
    case EMAIL_PREFERENCE_ERRORS.cooldown: return 'cooldown'
    case EMAIL_PREFERENCE_ERRORS.dailyLimit: return 'dailyLimit'
    case EMAIL_PREFERENCE_ERRORS.busy: return 'busy'
    case EMAIL_PREFERENCE_ERRORS.unconfirmedEmail: return 'unconfirmed'
    case EMAIL_PREFERENCE_ERRORS.sendFailed: return 'sendFailed'
    default: return 'error'
  }
}

/** Cuántos grupos/listas se nombran en el modal antes de "y N más". */
const SUMMARY_MAX_NAMED = 4

export function useAccountSettings({
  initialUsername,
  initialBio = null,
  initialAvatarColor,
  initialAvatarIcon,
  initialLocale,
  userEmail,
  isDemo,
  initialLibraryVisibility,
  deletionRequestedAt,
  initialRatingScale,
  initialWeeklyEmail,
  notify,
}: AccountSettingsInit) {
  const t = useTranslations('settings')
  const tErrors = useTranslations('errors')
  const currentLocale = useLocale()
  const router = useRouter()
  const pathname = usePathname()
  const toast = useToastContext()
  const say = (area: SettingsNotice['area'], message: string, type: SettingsNotice['type']) =>
    notify ? notify({ area, message, type }) : toast.show({ message, type })

  const safeInitialColor: AvatarColorName = isValidAvatarColor(initialAvatarColor)
    ? initialAvatarColor
    : 'blue'

  const [username, setUsername] = useState(initialUsername)
  const [bio, setBio] = useState(initialBio ?? '')
  const [bioError, setBioError] = useState('')
  const [avatarColor, setAvatarColor] = useState<AvatarColorName>(safeInitialColor)
  const [avatarIcon, setAvatarIcon] = useState<string | null>(initialAvatarIcon)
  const [locale, setLocale] = useState(initialLocale ?? currentLocale)
  const [saving, setSaving] = useState(false)
  const [usernameError, setUsernameError] = useState('')
  const [exporting, setExporting] = useState(false)
  const [importing, setImporting] = useState(false)
  const importInputRef = useRef<HTMLInputElement>(null)
  const [deleteModalOpen, setDeleteModalOpen] = useState(false)
  const [deleting, setDeleting] = useState(false)
  /** Contraseña para reautenticar el borrado (solo cuentas con contraseña). */
  const [deletePassword, setDeletePassword] = useState('')
  const [deleteError, setDeleteError] = useState<string | null>(null)
  /** El error de borrar es de la contraseña (falta o no es correcta): va en su campo. */
  const [deletePasswordError, setDeletePasswordError] = useState(false)
  const [deletionSummary, setDeletionSummary] = useState<DeletionSummary | null>(null)
  const [summaryLoading, setSummaryLoading] = useState(false)
  const [pendingDeletion, setPendingDeletion] = useState<string | null>(deletionRequestedAt)
  const [cancellingDeletion, setCancellingDeletion] = useState(false)
  const [libraryVisibility, setLibraryVisibility] = useState<LibraryVisibility | null>(initialLibraryVisibility)
  // F-03: títulos del fichero que no se encontraron en el proveedor.
  const [importUnresolved, setImportUnresolved] = useState(0)
  // F-28: escala de notas y correo semanal, que se guardan solos (sin el botón Guardar).
  const [ratingScale, setRatingScale] = useState<RatingScale | null>(initialRatingScale)
  const [scaleState, setScaleState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle')
  // F-33: avisos push de ESTE navegador (el permiso solo se pide al pulsar).
  const push = usePushSettings(currentLocale, { disabled: isDemo })
  const [weeklyEmail, setWeeklyEmail] = useState(initialWeeklyEmail)
  const [weeklyState, setWeeklyState] = useState<
    | 'idle'
    | 'saving'
    | 'on'
    | 'off'
    | 'pending'
    | 'resent'
    | 'cancelled'
    | 'cooldown'
    | 'dailyLimit'
    | 'busy'
    | 'unconfirmed'
    | 'sendFailed'
    | 'error'
    | 'stale'
  >(initialWeeklyEmail?.pending && !initialWeeklyEmail.weekly ? 'pending' : 'idle')

  // Cambio de email (R1 / art. 16 RGPD): formulario en línea.
  const [emailFormOpen, setEmailFormOpen] = useState(false)
  const [newEmail, setNewEmail] = useState('')
  const [emailError, setEmailError] = useState('')
  const [emailSending, setEmailSending] = useState(false)
  const [emailSentTo, setEmailSentTo] = useState<string | null>(null)
  const newEmailRef = useRef<HTMLInputElement>(null)
  // ACC-3: con un error, el foco vuelve al campo de usuario (su mensaje ya
  // va enlazado y con role="alert" desde KInput).
  const usernameRef = useRef<HTMLInputElement>(null)
  // A0: lo mismo para la bio (su error va en el campo, con role="alert").
  const bioRef = useRef<HTMLTextAreaElement>(null)

  function validateUsername(value: string): string {
    if (!USERNAME_REGEX.test(value)) return t('errorInvalidUsername')
    // El nombre que ya tiene no se revalida (puede ser anterior a la lista).
    if (value !== initialUsername && isReservedUsername(value)) return t('errorUsernameReserved')
    return ''
  }

  function handleUsernameChange(value: string) {
    setUsername(value)
    if (usernameError) setUsernameError(validateUsername(value))
  }

  /** El mismo tope que `PATCH /api/settings`: la bio se recorta y no pasa de `BIO_MAX_LENGTH`. */
  function validateBio(value: string): string {
    return value.trim().length > BIO_MAX_LENGTH ? t('bioTooLong', { max: BIO_MAX_LENGTH }) : ''
  }

  function handleBioChange(value: string) {
    setBio(value)
    if (bioError) setBioError(validateBio(value))
  }

  async function handleSave() {
    const validationError = validateUsername(username)
    if (validationError) {
      setUsernameError(validationError)
      usernameRef.current?.focus()
      return
    }
    setUsernameError('')
    const bioValidation = validateBio(bio)
    if (bioValidation) {
      setBioError(bioValidation)
      bioRef.current?.focus()
      return
    }
    setBioError('')
    // Vacía o solo espacios = sin bio (`null`), como hace la API.
    const nextBio = bio.trim()
    const bioChanged = nextBio !== (initialBio ?? '').trim()
    setSaving(true)

    try {
      await updateSettings({
          // Solo si cambió: así un nombre antiguo nunca bloquea guardar el
          // resto (y no se gasta una escritura admin en cada guardado).
          ...(username !== initialUsername ? { username } : {}),
          avatar_color: avatarColor,
          preferred_locale: locale,
          ...(libraryVisibility !== null && libraryVisibility !== initialLibraryVisibility
            ? { library_visibility: libraryVisibility }
            : {}),
          // Solo se envía si el usuario lo tocó: mandar la columna cuando su
          // migración aún no está aplicada haría fallar TODO el guardado,
          // incluidos nombre e idioma.
          ...(avatarIcon !== initialAvatarIcon ? { avatar_icon: avatarIcon } : {}),
          // A0: solo si cambió (la del perfil público).
          ...(bioChanged ? { bio: nextBio || null } : {}),
      })

      say('profile', t('saved'), 'success')

      // El header lo pinta el layout en el SERVIDOR: sin refrescarlo, el avatar
      // seguía mostrando las iniciales viejas hasta recargar a mano.
      router.refresh()

      if (locale !== currentLocale) {
        const newPath = pathname.replace(`/${currentLocale}/`, `/${locale}/`)
        router.push(newPath)
      }
    } catch (err) {
      if (err instanceof ApiError && err.code === 'conflict') {
        setUsernameError(
          err.message === SETTINGS_ERRORS.usernameReserved ? t('errorUsernameReserved') : t('errorUsernameExists')
        )
        usernameRef.current?.focus()
      } else if (err instanceof ApiError && err.code === 'invalid_input' && err.field === 'bio') {
        setBioError(t('bioTooLong', { max: BIO_MAX_LENGTH }))
        bioRef.current?.focus()
      } else {
        say('profile', t('errorSave'), 'error')
      }
    } finally {
      setSaving(false)
    }
  }

  async function handleRatingScale(next: string) {
    if (!isRatingScale(next) || next === ratingScale) return
    const previous = ratingScale
    setRatingScale(next)
    setScaleState('saving')
    try {
      await saveRatingScale(next)
      setScaleState('saved')
      // La escala se lee en el servidor (Biblioteca, diario): que no quede vieja en la caché del router.
      router.refresh()
    } catch {
      setRatingScale(previous)
      setScaleState('error')
    }
  }

  // Doble opt-in: activar solo PIDE el correo de confirmación (202); el
  // interruptor sigue apagado hasta que se pulsa el enlace de ese correo.
  async function handleWeeklyEmail(enabled: boolean) {
    if (!weeklyEmail || isDemo) return
    const previous = weeklyEmail
    if (!enabled) setWeeklyEmail({ ...weeklyEmail, weekly: false })
    setWeeklyState('saving')
    try {
      const data = await apiFetch<EmailPreferenceResult>('/api/email/preferences', {
        method: 'PUT',
        json: { weekly: enabled, consentVersion: WEEKLY_EMAIL_CONSENT_VERSION, locale: currentLocale },
      })
      if (data.pending) {
        setWeeklyEmail({ ...previous, weekly: false, pending: true })
        // Av0c: «Reenviar» con la confirmación ya pedida dice algo nuevo.
        setWeeklyState(previous.pending ? 'resent' : 'pending')
        return
      }
      setWeeklyEmail({ weekly: data.weekly === true, consentedAt: data.consentedAt ?? null, pending: false })
      // Av0c: «Anular» con la confirmación pendiente no es una baja: el enlace
      // enviado deja de valer y no llega nada.
      setWeeklyState(data.weekly ? 'on' : previous.pending && !enabled ? 'cancelled' : 'off')
    } catch (err) {
      setWeeklyEmail(previous)
      setWeeklyState(weeklyErrorState(err))
    }
  }

  async function handleChangeEmail(e: React.FormEvent) {
    e.preventDefault()
    const value = newEmail.trim()
    let error = ''
    if (!value.includes('@') || !value.includes('.')) error = tErrors('invalidEmail')
    else if (value.toLowerCase() === userEmail.toLowerCase()) error = t('changeEmailSame')
    setEmailError(error)
    if (error) {
      newEmailRef.current?.focus()
      return
    }

    setEmailSending(true)
    try {
      const supabase = createClient()
      const next = `/${currentLocale}/settings?email=confirmed`
      const { error: updateError } = await supabase.auth.updateUser(
        { email: value },
        {
          emailRedirectTo: `${window.location.origin}/api/auth/callback?next=${encodeURIComponent(next)}`,
        }
      )
      if (updateError) {
        setEmailError(tErrors(getAuthErrorKeyFromError(updateError)))
        newEmailRef.current?.focus()
        return
      }
      setEmailSentTo(value)
      setEmailFormOpen(false)
      setNewEmail('')
    } catch {
      setEmailError(tErrors('somethingWentWrong'))
    } finally {
      setEmailSending(false)
    }
  }

  async function handleExportData() {
    setExporting(true)
    try {
      const res = await fetch('/api/account/export')
      if (!res.ok) {
        say('data', t('exportDataError'), 'error')
        return
      }
      const data = await res.json()
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `kultura-export-${new Date().toISOString().slice(0, 10)}.json`
      document.body.appendChild(a)
      a.click()
      a.remove()
      URL.revokeObjectURL(url)
    } catch {
      say('data', t('exportDataError'), 'error')
    } finally {
      setExporting(false)
    }
  }

  async function handleImportData(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    // El input se resetea siempre: si no, reimportar el MISMO fichero tras un
    // fallo no dispararía el change y parecería que el botón no hace nada.
    event.target.value = ''
    if (!file) return

    setImporting(true)
    try {
      const payload = JSON.parse(await file.text())
      const result = await importKulturaExport(payload)
      say(
        'data',
        t('importDataSuccess', {
          count: result.libraryImported,
          lists: result.listsImported,
        }),
        'success'
      )
      setImportUnresolved(result.libraryUnresolved)
      // Saneamiento 1.4: lo que la base no guardó se dice (antes se daba por
      // importado). Reimportar el mismo archivo lo reintenta sin duplicar.
      const failed = result.libraryFailed + result.listItemsFailed + result.diaryFailed
      if (failed > 0 || (result.sectionsFailed?.length ?? 0) > 0) {
        say('data', t('importPartial', { count: failed }), 'error')
      }
      router.refresh()
    } catch {
      // Cubre un JSON corrupto, un fichero que no es nuestro y un fallo de red.
      say('data', t('importDataError'), 'error')
    } finally {
      setImporting(false)
    }
  }

  /** Abre el modal y pide el resumen de lo que se perdería (ROJO-7). */
  async function openDeleteModal() {
    setDeleteModalOpen(true)
    setDeletePassword('')
    setDeleteError(null)
    setDeletePasswordError(false)
    setDeletionSummary(null)
    setSummaryLoading(true)
    try {
      setDeletionSummary(await fetchDeletionSummary())
    } catch {
      // Sin resumen se enseña el texto genérico: borrar sigue siendo posible.
    } finally {
      setSummaryLoading(false)
    }
  }

  /** "Se borrarán 34 títulos… Tu grupo «Club» pasará a lucia_lee…" */
  function deletionMessage(summary: DeletionSummary | null): string {
    if (!summary) return summaryLoading ? t('deleteSummaryLoading') : t('deleteAccountConfirmMessage')
    const parts = [
      t('deleteSummaryLoses', {
        library: summary.library,
        lists: summary.lists,
        messages: summary.messages,
        friends: summary.friends,
      }),
    ]
    const named = (items: Array<{ name: string; successor: string | null }>, moved: string, gone?: string) => {
      for (const item of items.slice(0, SUMMARY_MAX_NAMED)) {
        if (item.successor) parts.push(t(moved, { name: item.name, user: item.successor }))
        else if (gone) parts.push(t(gone, { name: item.name }))
      }
      if (items.length > SUMMARY_MAX_NAMED) {
        parts.push(t('deleteSummaryMore', { count: items.length - SUMMARY_MAX_NAMED }))
      }
    }
    named(summary.groups ?? [], 'deleteSummaryGroupMoves', 'deleteSummaryGroupGone')
    named(summary.sharedLists ?? [], 'deleteSummaryListMoves')
    parts.push(
      summary.graceDays > 0
        ? t('deleteSummaryGrace', { days: summary.graceDays })
        : t('deleteSummaryNow')
    )
    return parts.join(' ')
  }

  async function handleCancelDeletion() {
    setCancellingDeletion(true)
    try {
      await cancelAccountDeletion()
      setPendingDeletion(null)
      say('deletion', t('deletionCancelled'), 'success')
      router.refresh()
    } catch {
      say('deletion', t('errorSave'), 'error')
    } finally {
      setCancellingDeletion(false)
    }
  }

  async function handleDeleteAccount() {
    setDeleting(true)
    setDeleteError(null)
    setDeletePasswordError(false)
    try {
      let result: Awaited<ReturnType<typeof deleteAccount>>
      try {
        result = await deleteAccount(deletePassword)
      } catch (err) {
        // Reautenticación: el error se queda en el modal, abierto, para corregir.
        const reason = err instanceof ApiError ? err.message : null
        // B7 (A4): vacía no es «incorrecta».
        if (reason === ACCOUNT_ERRORS.passwordRequired) {
          setDeleteError(t('deletePasswordMissing'))
          setDeletePasswordError(true)
        } else if (reason === ACCOUNT_ERRORS.wrongPassword) {
          setDeleteError(t('deletePasswordWrong'))
          setDeletePasswordError(true)
        } else if (reason === ACCOUNT_ERRORS.reauthRequired) {
          setDeleteError(t('deleteReauthRequired'))
        } else {
          setDeleteError(t('deleteAccountError'))
        }
        return
      }
      setDeleteModalOpen(false)
      const supabase = createClient()
      await unsubscribeCurrentDevice()
      clearAllProgress()
      await supabase.auth.signOut()
      router.push(
        result.scheduled
          ? `/${currentLocale}/login?account=deletion_scheduled&purge_at=${encodeURIComponent(result.purgeAt)}`
          : `/${currentLocale}/login?account=deleted`
      )
    } catch {
      setDeleteError(t('deleteAccountError'))
    } finally {
      setDeleting(false)
      setDeletePassword('')
    }
  }

  return {
    username,
    bio,
    bioError,
    bioRef,
    handleBioChange,
    avatarColor,
    setAvatarColor,
    avatarIcon,
    setAvatarIcon,
    locale,
    setLocale,
    saving,
    usernameError,
    exporting,
    importing,
    deleteModalOpen,
    setDeleteModalOpen,
    deleting,
    deletionSummary,
    pendingDeletion,
    cancellingDeletion,
    libraryVisibility,
    setLibraryVisibility,
    importUnresolved,
    ratingScale,
    scaleState,
    weeklyEmail,
    weeklyState,
    emailFormOpen,
    setEmailFormOpen,
    newEmail,
    setNewEmail,
    emailError,
    setEmailError,
    emailSending,
    emailSentTo,
    setEmailSentTo,
    importInputRef,
    push,
    newEmailRef,
    usernameRef,
    handleUsernameChange,
    handleSave,
    handleRatingScale,
    handleWeeklyEmail,
    handleChangeEmail,
    handleExportData,
    handleImportData,
    openDeleteModal,
    deletionMessage,
    handleCancelDeletion,
    handleDeleteAccount,
    deletePassword,
    setDeletePassword,
    deleteError,
    deletePasswordError,
    /** Se está pidiendo el resumen de lo que se borraría (B6: no se confirma hasta que llegue). */
    summaryLoading,
  }
}
