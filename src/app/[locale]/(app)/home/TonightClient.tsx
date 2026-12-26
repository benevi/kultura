'use client'

// ============================================================
// KULTURA — «Esta noche en tus plataformas» (F-25, PRO-6)
// Recibe del servidor SOLO los pendientes que ya se sabe que están en las
// plataformas del usuario. Ninguna petición desde el navegador.
// ============================================================

import { useTranslations } from 'next-intl'
import { Link } from '@/i18n/navigation'
import { KButton } from '@/components/ui/KButton'
import { PosterFrame } from '@/components/media/PosterFrame'
import type { TonightPick } from '@/lib/home/tonight'

function hrefOf(item: TonightPick): string {
  return `/media/${item.type}/${item.mediaId.split('_').slice(1).join('_')}`
}

function Poster({ item, sizes }: { item: TonightPick; sizes: string }) {
  return (
    // Sin `bg-surface-elevated`: antes el gradiente iba en el propio marco y lo
    // tapaba (el `background` en línea gana a la clase).
    <PosterFrame
      seed={item.mediaId}
      title={item.title}
      poster={item.poster}
      sizes={sizes}
      initials={false}
      zoom={false}
      elevated={false}
    />
  )
}

export function TonightClient({ picks, platforms }: { picks: TonightPick[]; platforms: string[] }) {
  const t = useTranslations('platforms')
  return (
    <section aria-labelledby="tonight-title" className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h2 id="tonight-title" className="font-display text-xl font-bold text-text-primary">
            {t('tonightTitle')}
          </h2>
          <p className="font-body text-sm text-text-tertiary">
            {t('tonightHint', { platforms: platforms.join(', ') })}
          </p>
        </div>
      </div>

      {picks.length === 0 ? (
        <div className="flex flex-col items-start gap-3 rounded-bento border border-surface-border bg-surface-default p-6">
          <p className="font-body text-sm font-medium text-text-primary">{t('tonightEmpty')}</p>
          <p className="font-body text-xs text-text-tertiary">{t('tonightEmptyHint')}</p>
          <KButton asChild size="sm" variant="secondary">
            <Link href="/settings#platforms">{t('editPlatforms')}</Link>
          </KButton>
        </div>
      ) : (
        <ul className="flex gap-5 overflow-x-auto pb-2 scrollbar-hide">
          {picks.map((item) => (
            <li key={item.mediaId} className="w-28 flex-shrink-0 md:w-36">
              <Link href={hrefOf(item)} className="group block">
                <Poster item={item} sizes="(max-width: 768px) 112px, 144px" />
                <p className="mt-2 line-clamp-2 font-display text-sm font-bold leading-tight text-text-primary" title={item.title}>
                  {item.title}
                </p>
                <p className="mt-0.5 line-clamp-1 font-body text-xs text-text-tertiary">{item.platforms.join(', ')}</p>
              </Link>
            </li>
          ))}
        </ul>
      )}

      <p className="font-body text-xs text-text-tertiary">
        {t('attribution')}
        {picks.length > 0 ? (
          <>
            {' · '}
            <Link href="/settings#platforms" className="inline-flex min-h-6 items-center underline-offset-4 hover:underline">
              {t('editPlatforms')}
            </Link>
          </>
        ) : null}
      </p>
    </section>
  )
}
