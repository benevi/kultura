'use client'

import { useEffect } from 'react'
// Sentry bajo demanda (F-22): un import estático metía ~15 KB gz del SDK en
// el JS inicial de todas las páginas.
import { loadSentry } from '@/lib/logger'
import { localeFromPathname } from '@/i18n/detect'
// Solo se leen cuatro textos sueltos: webpack descarta el resto del JSON en
// el bundle (este componente va en el JS de todas las páginas).
import es from '../../messages/es.json'
import en from '../../messages/en.json'

const COPY = {
  es: {
    title: es.errors.somethingWentWrong,
    description: es.errors.unexpectedDescription,
    retry: es.errors.tryAgain,
    home: es.errors.goHome,
  },
  en: {
    title: en.errors.somethingWentWrong,
    description: en.errors.unexpectedDescription,
    retry: en.errors.tryAgain,
    home: en.errors.goHome,
  },
}

/**
 * Hex de los tokens del sistema de diseño. Aquí no hay hojas de estilo ni fuentes de
 * la app: este documento sustituye al layout raíz y Next no carga su CSS, así
 * que todo va en línea y con la fuente del sistema.
 */
/**
 * Fase 8.5: `SALA_MARCA=1`, incrustada al construir (`next.config.mjs`). Aquí
 * no llega nada del servidor y este archivo va en el JS de todas las páginas.
 */
const SALA = process.env.SALA_ERROR_SKIN === 'sala'

const C = SALA
  ? {
      bg: '#171614', // --sala-background (oscuro)
      text: '#f2f0eb', // --sala-ink
      muted: '#b2b1ae', // --sala-ink-secondary
      border: '#f2f0eb', // el secundario de «Sala» lleva el borde de tinta
      primary: '#c0bdb8', // --sala-accent
      onPrimary: '#140e04', // --sala-accent-ink
    }
  : {
      bg: '#0c0d14', // --surface-base
      text: '#f4f5f8', // --text-primary
      muted: '#aeb0be', // --text-secondary
      border: '#303240', // --surface-border
      primary: '#fb40ad', // --accent-pink
      onPrimary: '#12080c', // --on-accent-pink
    }

const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif'

const button = {
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  height: SALA ? 48 : 44,
  padding: '0 24px',
  borderRadius: SALA ? 0 : 9999,
  fontFamily: FONT,
  fontSize: 16,
  fontWeight: SALA ? 600 : 700,
  textDecoration: 'none',
  cursor: 'pointer',
} as const

/**
 * Idioma por la URL del navegador. No `usePathname`: si lo que falla es el
 * propio router, el hook no tiene contexto y devolvía null (y `es` en /en).
 */
function currentLocale() {
  return localeFromPathname(typeof window === 'undefined' ? null : window.location.pathname)
}

/**
 * Error que tumba el layout raíz: pinta su propio `<html>` con el idioma de
 * la URL (TXT-4) y un `<main>` con encabezado (ACC-7).
 */
export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  const locale = currentLocale()
  const copy = COPY[locale]

  useEffect(() => {
    loadSentry()
      ?.then((Sentry) => Sentry.captureException(error))
      .catch(() => {})
  }, [error])

  return (
    <html lang={locale} suppressHydrationWarning style={{ backgroundColor: C.bg, colorScheme: 'dark' }}>
      <head>
        <title>{`${copy.title} · KULTURA`}</title>
        <meta name="robots" content="noindex" />
        <meta name="theme-color" content={C.bg} />
      </head>
      <body style={{ margin: 0, backgroundColor: C.bg, color: C.text, fontFamily: FONT }}>
        <main
          id="main"
          tabIndex={-1}
          style={{
            // 100vh menos el relleno vertical (sin cambiar box-sizing): sin barra de desplazamiento.
            minHeight: 'calc(100vh - 64px)',
            display: 'flex',
            flexDirection: 'column',
            alignItems: SALA ? 'flex-start' : 'center',
            justifyContent: 'center',
            gap: 24,
            padding: 32,
            textAlign: SALA ? 'left' : 'center',
            outline: 'none',
          }}
        >
          <h1 style={{ margin: 0, fontSize: 24, fontWeight: 800, lineHeight: 1.25 }}>{copy.title}</h1>
          <p style={{ margin: 0, maxWidth: 384, color: C.muted, fontSize: 16, lineHeight: 1.5 }}>
            {copy.description}
          </p>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, justifyContent: SALA ? 'flex-start' : 'center' }}>
            <button
              type="button"
              onClick={reset}
              style={{ ...button, border: 'none', backgroundColor: C.primary, color: C.onPrimary, fontWeight: SALA ? 600 : 800 }}
            >
              {copy.retry}
            </button>
            <a href={`/${locale}`} style={{ ...button, border: `${SALA ? 2 : 1}px solid ${C.border}`, color: C.text, ...(SALA ? { height: 44 } : {}) }}>
              {copy.home}
            </a>
          </div>
        </main>
      </body>
    </html>
  )
}
