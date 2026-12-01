'use client'

// ============================================================
// KULTURA — El detalle de un grupo en «Sala» (fase 8.5 G3, bandera SALA_GRUPOS)
// La cabecera y sus acciones; debajo, el muro y «Miembros» de hoy (`children`)
// hasta G4 y G5.
//
// - Una franja con el color del grupo (como la cabecera de persona de Perfil),
//   color plano y con la tinta que se lee sobre él; sin color legible, el
//   panel de «Sala». El icono (adorno) y el nombre entero como `h1`, sin
//   recortar.
// - Debajo, en texto: «Grupo privado» si lo es y el número real de miembros
//   (B6: un `count` en la base, no los 20 de la lista); la descripción.
// - Acciones: «Invitar amigos» (el dueño, `SalaInviteFriends`), «Unirse» /
//   «Salir del grupo» (`SalaGroupMembership`) y «Denunciar» (`ReportButton`
//   de «Sala»), que no ve el dueño.
// - El dueño, además: «Editar grupo» y «Eliminar grupo» (`SalaGroupManage`,
//   G6). Lo editado se pinta al momento, sin esperar al servidor.
//
// Solo se carga con `next/dynamic` (`SalaGroupDetailLazy`).
// ============================================================

import '@/styles/sala/tokens.css'
import '@/styles/sala/fonts.css'

import { useEffect, useState, type CSSProperties, type ReactNode } from 'react'
import { useTranslations } from 'next-intl'
import { cn } from '@/lib/utils/index'
import { readableTextOn } from '@/lib/design/color'
import { ReportButton } from '@/components/social/ReportButton'
import { SalaGroupIcon } from './SalaGroupIcon'
import { SalaGroupManage } from './SalaGroupManage'
import { SalaGroupMembership } from './SalaGroupMembership'
import { SalaInviteFriends } from './SalaInviteFriends'

const INK_DARK = 'oklch(16% 0 0)'
const INK_LIGHT = 'oklch(98% 0 0)'

/** La franja: el color del grupo con la tinta que mejor se lee; sin color legible, nada. */
export function groupBand(color: string | null | undefined): CSSProperties | null {
  if (!color) return null
  const readable = readableTextOn(color)
  if (!readable) return null
  return { backgroundColor: color, color: readable === 'dark' ? INK_DARK : INK_LIGHT }
}

export interface SalaGroupDetailGroup {
  id: string
  name: string
  description: string | null
  coverColor: string
  icon: string | null
  isPublic: boolean
}

export interface SalaGroupDetailProps {
  group: SalaGroupDetailGroup
  memberCount: number
  isMember: boolean
  isOwner: boolean
  /** Si puede unirse o salir (un privado no se ofrece a quien no es miembro). */
  canJoin: boolean
  children?: ReactNode
}

export function SalaGroupDetail({ group: fromServer, memberCount, isMember, isOwner, canJoin, children }: SalaGroupDetailProps) {
  const t = useTranslations('groups')
  const tc = useTranslations('common')
  // Lo que se acaba de guardar en «Editar grupo» (G6), hasta que el servidor
  // vuelva a pintar la página con ello.
  const [group, setGroup] = useState(fromServer)
  useEffect(() => setGroup(fromServer), [fromServer])
  const band = groupBand(group.coverColor)

  return (
    <main data-sala-group="" className="page-grid [&>*]:max-w-3xl py-6 md:py-8 flex flex-col gap-8 font-sala-text text-sala-ink">
      <header data-sala-group-header="">
        <div
          data-sala-group-band=""
          style={band ?? undefined}
          className={cn('flex items-center gap-4 p-4 sm:gap-6 sm:p-6 md:p-8', !band && 'bg-sala-panel text-sala-ink')}
        >
          <SalaGroupIcon
            name={group.name}
            icon={group.icon}
            coverColor={band ? null : group.coverColor}
            className="h-16 w-16 border-4 border-current sm:h-20 sm:w-20"
          />
          <h1 className="min-w-0 flex-1 sala-type-heading [overflow-wrap:anywhere]">{group.name}</h1>
        </div>
        <div className="mt-4 flex flex-col gap-4 md:flex-row md:items-start md:justify-between md:gap-8">
          <div className="min-w-0 max-w-prose">
            <p data-sala-group-facts="" className="sala-type-small text-sala-ink-secondary">
              {group.isPublic ? null : (
                <>
                  {t('sala.privateGroup')}
                  <span aria-hidden="true"> · </span>
                  <span className="sr-only">, </span>
                </>
              )}
              {t('membersCount', { count: memberCount })}
            </p>
            {group.description ? (
              <p data-sala-group-description="" className="mt-2 whitespace-pre-line sala-type-text [overflow-wrap:anywhere]">
                {group.description}
              </p>
            ) : null}
          </div>
          <div data-sala-group-actions="" className="flex shrink-0 flex-wrap items-start gap-3 md:justify-end">
            {isOwner ? <SalaInviteFriends groupId={group.id} /> : null}
            {isOwner ? (
              <SalaGroupManage
                group={group}
                onSaved={(saved) =>
                  setGroup((prev) => ({
                    ...prev,
                    name: saved.name,
                    description: saved.description,
                    icon: saved.icon,
                    isPublic: saved.isPublic,
                  }))
                }
              />
            ) : null}
            {canJoin && !isOwner ? (
              <SalaGroupMembership groupId={group.id} groupName={group.name} isMember={isMember} isPublic={group.isPublic} />
            ) : null}
            {isOwner ? null : (
              <ReportButton targetType="group" targetId={group.id} contextLabel={group.name} skin="sala" closeLabel={tc('close')} />
            )}
          </div>
        </div>
      </header>

      {children}
    </main>
  )
}
