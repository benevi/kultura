// ============================================================
// KULTURA — Route Handler: /api/ai-recommendations
// GET: recomendaciones de "Para ti" del día (D-06).
//
// Solo se llama cuando el usuario pulsa "Recomiéndame": el componente ya no
// pide nada al montarse. Como mucho UNA llamada al modelo por usuario y día,
// sea cual sea el idioma (`getDailyAiRecommendations`, guardada en `ai_recs`) y un tope global
// diario compartido con las traducciones (`AI_DAILY_CALL_CAP`). Al llegar al
// tope se responde `{ source: 'match', capped: true }` con el orden por match.
//
// Respuesta: `{ data: AiRecsResult & { starter? } }` o `{ error: { code } }`
// (saneamiento 7 y 9).
//
// ANTHROPIC_API_KEY solo se usa en el servidor — nunca en el cliente.
// ============================================================

import { ok, rateLimit, requireUser } from '@/lib/api/route'
import { getDailyAiRecommendations, readTodayAiRecommendations } from '@/lib/claude/recommendations'
import { getStarterItems } from '@/lib/recommendations/starter'
import { getUserStats } from '@/lib/library/stats'
import { localeFromRequest } from '@/lib/media/request-locale'
import { localizeGenreLabels } from '@/lib/api/genre-label-maps'
import type { AiRecsResult } from '@/lib/claude/recommendations'

// 5 req/min para GENERAR: frena a quien martillea la ruta cuando no hay nada
// guardado (cada intento barre proveedores y puede gastar cupo de IA).
const AI_LIMIT = { windowMs: 60_000, max: 5 }

/** Los géneros se pintan en «por qué te la recomendamos»: van en el idioma de la página. */
function withGenreLabels(result: AiRecsResult, locale: string): AiRecsResult {
  return {
    ...result,
    recommendations: result.recommendations.map((rec) =>
      rec.item.genres ? { ...rec, item: { ...rec.item, genres: localizeGenreLabels(rec.item.genres, locale) } } : rec
    ),
  }
}

/** GET /api/ai-recommendations */
export async function GET(request: Request) {
  const auth = await requireUser()
  if (!auth.ok) return auth.response
  const { user, supabase } = auth

  // El de la página que las pide: `getLocale()` da siempre «es» en `/api/*`.
  const locale = localeFromRequest(request)

  // Lo de hoy, si ya existe, se sirve ANTES del límite por minuto: es una
  // lectura sin coste y, sobre todo, la cuenta demo (E-DEMO) la comparten
  // todos los visitantes, que con el límite delante se pisarían en cuanto
  // pulsaran cinco a la vez. Su biblioteca no cambia: una generación al día
  // les vale a todos.
  const today = await readTodayAiRecommendations(user.id, locale)
  if (today) return ok(withGenreLabels(today, locale))

  const limited = await rateLimit(request, { key: 'ai-recommendations', limit: AI_LIMIT, userId: user.id })
  if (limited) return limited

  const stats = await getUserStats(user.id)
  const topGenres = stats.topGenres.map((g) => g.genre)

  const result = await getDailyAiRecommendations(user.id, topGenres, locale, supabase)

  // Sin recomendaciones (biblioteca corta o ningún proveedor respondió) Inicio
  // no se queda vacío: lo más popular ahora mismo, un título de cada formato.
  if (result.recommendations.length === 0) {
    const starter = await getStarterItems(locale)
    return ok({ ...result, starter })
  }

  return ok(withGenreLabels(result, locale))
}
