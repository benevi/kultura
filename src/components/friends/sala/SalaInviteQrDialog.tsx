'use client'

// ============================================================
// KULTURA — El QR de la invitación en «Sala» (fase 8.5 AM2, P3)
//
// - El código se genera aquí, en el navegador, con `uqr` (MIT, sin
//   dependencias ni red): el enlace no sale a ningún servicio. Este archivo
//   (y con él `uqr`) solo se descarga al pulsar «Ver código QR»
//   (`next/dynamic` en `SalaFriends`).
// - El QR es una imagen (`role="img"` con nombre); su alternativa es el propio
//   enlace, a la vista en un campo de solo lectura con su etiqueta, y
//   «Copiar enlace», que lo anuncia. Si no se puede copiar, se dice y el
//   enlace queda seleccionado para copiarlo a mano.
// - Negro sobre blanco con cuatro módulos de margen (lo que pide la norma
//   para que la cámara lo lea), también en alto contraste
//   (`forced-color-adjust: none`) y en el tema oscuro.
// ============================================================

import { useId, useMemo, useRef, useState } from 'react'
import { useTranslations } from 'next-intl'
import { encode } from 'uqr'
import { SalaButton } from '@/components/sala/SalaButton'
import { SalaDialog } from '@/components/sala/SalaDialog'
import { SalaInput } from '@/components/sala/SalaInput'

/** Margen en módulos alrededor del código (zona de silencio de la norma). */
const QUIET = 4

/** Un trazado con un cuadrado de 1 × 1 por cada módulo negro. */
export function qrPath(url: string): { size: number; d: string } {
  const { data } = encode(url, { ecc: 'M', border: 0 })
  let d = ''
  data.forEach((row, y) =>
    row.forEach((dark, x) => {
      if (dark) d += `M${x + QUIET} ${y + QUIET}h1v1h-1z`
    })
  )
  return { size: data.length + QUIET * 2, d }
}

export interface SalaInviteQrDialogProps {
  open: boolean
  onClose: () => void
  /** El enlace de invitación entero (firmado). */
  url: string
}

export function SalaInviteQrDialog({ open, onClose, url }: SalaInviteQrDialogProps) {
  const t = useTranslations('friends')
  const ti = useTranslations('invite')
  const tc = useTranslations('common')
  const fieldId = useId()
  const inputRef = useRef<HTMLInputElement>(null)
  const [copy, setCopy] = useState<'idle' | 'copied' | 'error'>('idle')
  const qr = useMemo(() => qrPath(url), [url])

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(url)
      setCopy('copied')
    } catch {
      setCopy('error')
      inputRef.current?.select()
    }
  }

  return (
    <SalaDialog
      open={open}
      onClose={onClose}
      title={t('sala.qrTitle')}
      description={t('sala.qrDescription')}
      closeLabel={tc('close')}
      variant="sheet"
      footer={
        <SalaButton variant="primary" onClick={() => void copyLink()}>
          {t('sala.copyLink')}
        </SalaButton>
      }
    >
      <div className="flex flex-col gap-5">
        <svg
          role="img"
          aria-label={t('sala.qrImageLabel')}
          viewBox={`0 0 ${qr.size} ${qr.size}`}
          shapeRendering="crispEdges"
          data-sala-invite-qr=""
          className="block h-auto w-full max-w-[16rem] self-center [forced-color-adjust:none]"
        >
          <rect width={qr.size} height={qr.size} fill="#fff" />
          <path d={qr.d} fill="#000" />
        </svg>
        <SalaInput
          ref={inputRef}
          id={fieldId}
          type="url"
          label={t('sala.linkLabel')}
          value={url}
          readOnly
          onFocus={(e) => e.currentTarget.select()}
        />
        <p role="status" className="sala-type-small text-sala-ink-secondary">
          {copy === 'copied' ? ti('copied') : null}
          {copy === 'error' ? t('sala.copyLinkError') : null}
        </p>
      </div>
    </SalaDialog>
  )
}
