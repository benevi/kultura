import { cn } from '@/lib/utils/index'
import { AVATAR_ICONS, isValidAvatarIcon } from '@/components/icons/avatars'

/**
 * El icono de un grupo en «Sala» (fase 8.5 G1, B21): el personaje que eligió
 * quien lo creó o, si no hay, la inicial del nombre, en un cuadro de 48 px
 * con borde de tinta y el color del grupo. Es adorno (`aria-hidden`): el
 * nombre del grupo va siempre al lado, en texto.
 */
export function SalaGroupIcon({
  name,
  icon,
  coverColor,
  className,
}: {
  name: string
  icon: string | null
  coverColor: string | null
  className?: string
}) {
  const Icon = icon && isValidAvatarIcon(icon) ? AVATAR_ICONS[icon] : null
  const initial = name.trim().slice(0, 1).toLocaleUpperCase()
  return (
    <span
      aria-hidden="true"
      data-sala-group-icon=""
      className={cn(
        'flex h-12 w-12 shrink-0 items-center justify-center border-2 border-sala-ink bg-sala-background',
        'forced-colors:border-[CanvasText]',
        className
      )}
      style={coverColor ? { backgroundColor: coverColor } : undefined}
    >
      {Icon ? (
        <Icon className="h-full w-full" />
      ) : (
        <span className="flex h-8 w-8 items-center justify-center bg-sala-background sala-type-label text-sala-ink">
          {initial || '·'}
        </span>
      )}
    </span>
  )
}
