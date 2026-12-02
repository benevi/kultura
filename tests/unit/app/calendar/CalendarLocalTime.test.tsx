// ============================================================
// Fase 8.5 Cal2 — la hora de un evento en la zona del navegador (Q3 b).
// ============================================================

import { render, screen } from '@testing-library/react'
import { describe, it, expect } from 'vitest'
import { CalendarLocalTime, localTimeLabel } from '@/components/calendar/sala/CalendarLocalTime'

// 2026-12-14 22:30 UTC = 23:30 en Madrid (lunes 14), 07:30 del martes 15 en Tokio, 17:30 en Nueva York.
const AT = '2026-12-14T22:30:00.000Z'

describe('localTimeLabel', () => {
  it('mismo día que el encabezado: solo la hora', () => {
    expect(localTimeLabel(AT, '2026-12-14', 'es', 'Europe/Madrid')).toBe('23:30')
    expect(localTimeLabel(AT, '2026-12-14', 'en', 'America/New_York')).toBe('17:30')
  })

  it('otro día en la zona de quien mira: el día delante', () => {
    expect(localTimeLabel(AT, '2026-12-14', 'es', 'Asia/Tokyo')).toBe('martes 15, 07:30')
    expect(localTimeLabel(AT, '2026-12-14', 'en', 'Asia/Tokyo')).toBe('Tuesday 15, 07:30')
  })

  it('instante roto: null (se queda la hora de Madrid)', () => {
    expect(localTimeLabel('no', '2026-12-14', 'es', 'Asia/Tokyo')).toBeNull()
  })
})

describe('CalendarLocalTime', () => {
  it('cambia la hora de Madrid por la del navegador al montar, en un <time> con el instante', async () => {
    render(
      <CalendarLocalTime at={AT} day="2026-12-14" locale="es">
        23:30 (hora de Madrid)
      </CalendarLocalTime>
    )
    const time = await screen.findByText((_, el) => el?.getAttribute('data-calendar-time') === 'local')
    expect(time.tagName).toBe('TIME')
    expect(time).toHaveAttribute('datetime', AT)
    expect(time.textContent).toBe(localTimeLabel(AT, '2026-12-14', 'es'))
    expect(time.textContent).not.toContain('Madrid')
  })
})
