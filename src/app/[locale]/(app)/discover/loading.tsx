import { getTranslations } from 'next-intl/server'
import { SalaGridSkeletonLazy } from '@/components/library/sala/SalaGridSkeletonLazy'
import { salaDescubrirEnabled } from '@/lib/flags/sala'

export default async function DiscoverLoading() {
  if (await salaDescubrirEnabled()) {
    const t = await getTranslations('common')
    return <SalaGridSkeletonLazy loadingLabel={t('loading')} />
  }
  return (
    <main className="page-grid py-8">
      {/* Filter bar skeleton */}
      <div className="animate-pulse flex gap-2 mb-6">
        {['w-[80px]', 'w-[60px]', 'w-[72px]', 'w-[56px]', 'w-[68px]', 'w-[64px]', 'w-[76px]'].map((w, i) => (
          <div
            key={i}
            className={`h-8 bg-surface-elevated rounded-pill flex-shrink-0 ${w}`}
          />
        ))}
      </div>

      {/* Media grid skeleton */}
      <div className="animate-pulse grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 gap-3 md:gap-4">
        {Array.from({ length: 18 }).map((_, i) => (
          <div key={i} className="flex flex-col gap-2">
            <div className="aspect-[2/3] bg-surface-elevated rounded-2xl" />
            <div className="h-3 w-3/4 bg-surface-elevated rounded-button" />
            <div className="h-3 w-1/2 bg-surface-elevated rounded-button" />
          </div>
        ))}
      </div>
    </main>
  )
}
