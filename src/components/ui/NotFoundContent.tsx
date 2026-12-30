import { KButton } from '@/components/ui/KButton'

interface NotFoundContentProps {
  title: string
  description: string
  goHome: string
  homeHref: string
  /** Segunda salida: buscar (con sesión) o los rankings (sin ella). */
  more: { href: string; label: string }
  /** Dentro del armazón de la app: no ocupa la pantalla entera. */
  inApp?: boolean
}

/** Contenido de las 404. Es la única región de la página: `<main>` (ACC-7) y destino de "Saltar al contenido". */
export function NotFoundContent({ title, description, goHome, homeHref, more, inApp = false }: NotFoundContentProps) {
  return (
    <main
      id="main"
      tabIndex={-1}
      className={`flex flex-col items-center justify-center gap-6 p-8 text-center bg-surface-base ${inApp ? 'min-h-[60vh]' : 'min-h-screen'}`}
    >
      <p aria-hidden="true" className="text-7xl font-display font-bold text-text-secondary">404</p>
      <h1 className="text-2xl font-display font-bold text-text-primary">{title}</h1>
      <p className="text-text-secondary max-w-sm">{description}</p>
      <div className="flex flex-wrap justify-center gap-3">
        <KButton asChild variant="primary">
          <a href={homeHref}>{goHome}</a>
        </KButton>
        <KButton asChild variant="secondary">
          <a href={more.href}>{more.label}</a>
        </KButton>
      </div>
    </main>
  )
}
