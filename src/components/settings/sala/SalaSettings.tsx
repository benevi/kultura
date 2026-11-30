'use client'

// ============================================================
// KULTURA — /settings en «Sala» (fase 8.5 A1, bandera SALA_AJUSTES)
//
// El armazón: `h1` «Ajustes» y una sola columna ([P6]) con un `h2` por
// sección, en este orden ([P8]): Perfil · Cuenta · Preferencias · Plataformas ·
// Privacidad · Avisos · Tus datos · Eliminar cuenta.
//
// - Perfil y Cuenta (A1), Preferencias, Plataformas y Privacidad (A2) ya son
//   de «Sala». Avisos, Tus datos y Eliminar cuenta, con las piezas de hoy
//   dentro del armazón hasta A3–A4.
// - Todo se guarda al momento salvo el Perfil, que tiene su botón y avisa al
//   salir con cambios ([P3]). Por eso el idioma y la visibilidad ya no viajan
//   con un botón: el idioma guarda `preferred_locale` y cambia la URL a la vez
//   ([P2], B2; el botón pulsado es el de la URL) y la visibilidad se guarda al
//   elegirla (B5), con su estado y vuelta atrás si falla.
// - El borrado programado se avisa arriba con `SalaNotice` y «Cancelar el
//   borrado». Los resultados (exportar, importar, cancelar el borrado) se
//   quedan en su sección, no en un toast (B9).
//
// La lógica sigue en `useAccountSettings` (con `notify`); el perfil, en
// `useSalaProfileForm`. Solo se carga con `next/dynamic` (`SalaSettingsLazy`):
// con la bandera apagada /settings no descarga su código ni sus hojas.
// ============================================================

import '@/styles/sala/tokens.css'
import '@/styles/sala/fonts.css'

import { useState } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import { useRouter as useIntlRouter, usePathname as useIntlPathname } from '@/i18n/navigation'
import { useAccountSettings, type SettingsNotice } from '@/hooks/useAccountSettings'
import { updateSettings } from '@/lib/settings/client'
import type { LibraryVisibility } from '@/lib/account/identity'
import { purgeDate } from '@/lib/account/identity'
import type { RatingScale } from '@/types/library'
import { SalaButton } from '@/components/sala/SalaButton'
import { SalaConfirmDialog } from '@/components/sala/SalaConfirmDialog'
import { SalaNotice } from '@/components/sala/SalaNotice'
import { WeeklyEmailSection } from '@/app/[locale]/(app)/settings/_components/WeeklyEmailSection'
import { PushSection } from '@/app/[locale]/(app)/settings/_components/PushSection'
import { DangerZoneSection } from '@/app/[locale]/(app)/settings/_components/DangerZoneSection'
import { DeleteAccountModal } from '@/app/[locale]/(app)/settings/_components/DeleteAccountModal'
import { formatDay } from '@/app/[locale]/(app)/settings/_components/shared'
import { SalaProfileSection } from './SalaProfileSection'
import { SalaAccountSection } from './SalaAccountSection'
import { SalaPreferencesSection } from './SalaPreferencesSection'
import { SalaPlatformsSection } from './SalaPlatformsSection'
import { SalaPrivacySection } from './SalaPrivacySection'
import type { PlatformRegion } from '@/lib/platforms/platforms'
import { useSalaProfileForm } from './useSalaProfileForm'
import { useUnsavedGuard } from './useUnsavedGuard'

/** Los mismos datos que recibe `SettingsForm` (los pasa la página). */
export interface SalaSettingsProps {
  initialUsername: string
  initialBio: string | null
  initialAvatarColor: string
  initialAvatarIcon: string | null
  initialLocale: string | null
  userEmail: string
  isDemo: boolean
  emailConfirmed: boolean
  initialLibraryVisibility: LibraryVisibility | null
  deletionRequestedAt: string | null
  graceDays: number
  hasPassword: boolean
  /** F-25: plataformas guardadas; `null` sin su tabla (la sección no se enseña). */
  initialPlatforms: { services: number[]; region: PlatformRegion } | null
  initialRatingScale: RatingScale | null
  initialWeeklyEmail: { weekly: boolean; consentedAt: string | null; pending?: boolean } | null
}

type Notices = Partial<Record<SettingsNotice['area'], SettingsNotice>>

/** Una sección del armazón: `h2` con su `id` y la región con su nombre. */
function Section({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  const titleId = `settings-${id}-title`
  return (
    <section
      id={`settings-${id}`}
      aria-labelledby={titleId}
      data-sala-settings-section={id}
      className="flex scroll-mt-24 flex-col gap-6 border-t-2 border-sala-ink pt-6"
    >
      <h2 id={titleId} className="sala-type-data">
        {title}
      </h2>
      {children}
    </section>
  )
}

/** Un resultado en su sección, en una región que ya estaba (se anuncia al llegar). */
function NoticeRegion({ area, notice }: { area: string; notice: SettingsNotice | undefined }) {
  return (
    <div role="status" data-sala-settings-notice={area}>
      {notice ? (
        <SalaNotice tone={notice.type} live="off">
          {notice.message}
        </SalaNotice>
      ) : null}
    </div>
  )
}

export function SalaSettings({
  initialUsername,
  initialBio,
  initialAvatarColor,
  initialAvatarIcon,
  initialLocale,
  userEmail,
  isDemo,
  emailConfirmed,
  initialLibraryVisibility,
  deletionRequestedAt,
  graceDays,
  hasPassword,
  initialPlatforms,
  initialRatingScale,
  initialWeeklyEmail,
}: SalaSettingsProps) {
  const t = useTranslations('settings')
  const currentLocale = useLocale()
  const intlRouter = useIntlRouter()
  const intlPathname = useIntlPathname()

  const [notices, setNotices] = useState<Notices>({})
  const settings = useAccountSettings({
    initialUsername,
    initialBio,
    initialAvatarColor,
    initialAvatarIcon,
    initialLocale,
    userEmail,
    isDemo,
    initialLibraryVisibility,
    deletionRequestedAt,
    initialRatingScale,
    initialWeeklyEmail,
    notify: (notice) => setNotices((all) => ({ ...all, [notice.area]: notice })),
  })
  const { pendingDeletion, weeklyEmail, push } = settings

  const profile = useSalaProfileForm({ initialUsername, initialBio, initialAvatarColor, initialAvatarIcon })
  const unsaved = useUnsavedGuard(profile.dirty)

  // B2: el idioma elegido es el de la URL (antes, el guardado, aunque la
  // interfaz estuviera en el otro). Se guarda y se cambia la URL a la vez.
  const [languageState, setLanguageState] = useState<'idle' | 'saving' | 'error'>('idle')
  function changeLocale(next: string) {
    if (next === currentLocale || languageState === 'saving') return
    unsaved.guard(async () => {
      setLanguageState('saving')
      try {
        await updateSettings({ preferred_locale: next })
        intlRouter.replace(intlPathname, { locale: next })
      } catch {
        setLanguageState('error')
      }
    })
  }

  const showNotifications = weeklyEmail !== null || (push.state !== 'hidden' && push.state !== 'loading')

  return (
    <main
      data-sala-settings=""
      className="page-grid [&>*]:max-w-[720px] py-6 md:py-8 font-sala-text text-sala-ink"
    >
      <div className="flex flex-col gap-10">
        <h1 className="sala-type-heading">{t('title')}</h1>

        {/* ROJO-7: borrado programado; mientras no venza, se puede deshacer. */}
        {pendingDeletion ? (
          <SalaNotice
            tone="warning"
            live="off"
            data-sala-settings-deletion=""
            action={
              <SalaButton
                variant="secondary"
                onClick={settings.handleCancelDeletion}
                loading={settings.cancellingDeletion}
                loadingLabel={t('sala.cancellingDeletion')}
              >
                {t('cancelDeletion')}
              </SalaButton>
            }
          >
            {t('deletionPending', { date: formatDay(purgeDate(pendingDeletion), currentLocale) })}
          </SalaNotice>
        ) : null}
        <NoticeRegion area="deletion" notice={notices.deletion} />

        <Section id="profile" title={t('profile')}>
          <SalaProfileSection form={profile} />
        </Section>

        <Section id="account" title={t('sala.sections.account')}>
          <SalaAccountSection userEmail={userEmail} isDemo={isDemo} emailConfirmed={emailConfirmed} settings={settings} />
        </Section>

        <Section id="preferences" title={t('preferences')}>
          <SalaPreferencesSection
            languageState={languageState}
            onLocale={changeLocale}
            ratingScale={settings.ratingScale}
            scaleState={settings.scaleState}
            handleRatingScale={settings.handleRatingScale}
          />
        </Section>

        {/* F-25: solo si su tabla existe (la página pasa `null` sin la migración). */}
        {initialPlatforms ? (
          <Section id="platforms" title={t('sala.sections.platforms')}>
            <SalaPlatformsSection
              initialServices={initialPlatforms.services}
              initialRegion={initialPlatforms.region}
              isDemo={isDemo}
            />
          </Section>
        ) : null}

        {initialLibraryVisibility !== null ? (
          <Section id="privacy" title={t('privacy')}>
            <SalaPrivacySection initialVisibility={initialLibraryVisibility} />
          </Section>
        ) : null}

        {showNotifications ? (
          <Section id="notifications" title={t('sala.sections.notifications')}>
            {weeklyEmail !== null ? (
              <WeeklyEmailSection
                isDemo={isDemo}
                weeklyEmail={weeklyEmail}
                weeklyState={settings.weeklyState}
                handleWeeklyEmail={settings.handleWeeklyEmail}
              />
            ) : null}
            {push.state !== 'hidden' && push.state !== 'loading' ? <PushSection isDemo={isDemo} push={push} /> : null}
          </Section>
        ) : null}

        <Section id="data" title={t('sala.sections.data')}>
          <DangerZoneSection
            part="data"
            graceDays={graceDays}
            exporting={settings.exporting}
            handleExportData={settings.handleExportData}
            importing={settings.importing}
            importInputRef={settings.importInputRef}
            handleImportData={settings.handleImportData}
            importUnresolved={settings.importUnresolved}
            openDeleteModal={settings.openDeleteModal}
          />
          <NoticeRegion area="data" notice={notices.data} />
        </Section>

        <Section id="delete" title={t('deleteAccount')}>
          <DangerZoneSection
            part="delete"
            graceDays={graceDays}
            exporting={settings.exporting}
            handleExportData={settings.handleExportData}
            importing={settings.importing}
            importInputRef={settings.importInputRef}
            handleImportData={settings.handleImportData}
            importUnresolved={settings.importUnresolved}
            openDeleteModal={settings.openDeleteModal}
          />
        </Section>
      </div>

      <DeleteAccountModal
        hasPassword={hasPassword}
        deleteModalOpen={settings.deleteModalOpen}
        setDeleteModalOpen={settings.setDeleteModalOpen}
        deletionMessage={settings.deletionMessage}
        deletionSummary={settings.deletionSummary}
        handleDeleteAccount={settings.handleDeleteAccount}
        deleting={settings.deleting}
        deleteError={settings.deleteError}
        deletePassword={settings.deletePassword}
        setDeletePassword={settings.setDeletePassword}
      />

      <SalaConfirmDialog
        open={unsaved.asking}
        title={t('sala.unsavedTitle')}
        message={t('sala.unsavedMessage')}
        confirmLabel={t('sala.unsavedLeave')}
        cancelLabel={t('sala.unsavedStay')}
        onConfirm={unsaved.leave}
        onCancel={unsaved.stay}
        danger
      />
    </main>
  )
}
