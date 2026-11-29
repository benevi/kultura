import { useTranslations } from 'next-intl'
import { KTextarea } from '@/components/ui/KTextarea'
import { BIO_MAX_LENGTH } from '@/lib/settings/errors'
import { cn } from '@/lib/utils/index'
import { row, type AccountSettings } from './shared'

type Props = Pick<AccountSettings, 'bio' | 'bioError' | 'bioRef' | 'handleBioChange'>

/**
 * Perfil › bio (fase 8.5 A0). Antes solo se editaba en el perfil viejo; el
 * perfil en «Sala» manda aquí con «Editar perfil». Se guarda con «Guardar
 * cambios», como el nombre.
 *
 * - La ayuda dice que es pública (perfil y `/u/…`, también sin cuenta).
 * - El contador va debajo, enlazado con `aria-describedby`; solo se anuncia
 *   al llegar al tope (si se anunciara cada tecla, el lector no callaría).
 * - El error lo pinta `KTextarea` con `role="alert"` y el hook lleva el foco
 *   al campo.
 */
export function BioRow({ bio, bioError, bioRef, handleBioChange }: Props) {
  const t = useTranslations('settings')
  const full = bio.length >= BIO_MAX_LENGTH
  const count = t('bioCount', { count: bio.length, max: BIO_MAX_LENGTH })

  return (
    <div className={cn(row, 'flex flex-col gap-2')}>
      <KTextarea
        ref={bioRef}
        id="bio"
        name="bio"
        label={t('bio')}
        hint={bioError ? undefined : t('bioHint')}
        error={bioError || undefined}
        value={bio}
        onChange={(e) => handleBioChange(e.target.value)}
        maxLength={BIO_MAX_LENGTH}
        rows={3}
        aria-describedby="bio-count"
        className="resize-none"
      />
      <p
        id="bio-count"
        className={cn('self-end font-body text-xs', full ? 'font-bold text-text-primary' : 'text-text-tertiary')}
      >
        {count}
      </p>
      <span aria-live="polite" className="sr-only">
        {full ? count : ''}
      </span>
    </div>
  )
}
