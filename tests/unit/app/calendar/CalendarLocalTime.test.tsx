// ============================================================
// Fase 8.5 Cal2 — la hora de un evento en la zona del navegador (Q3 b).
// ============================================================

import { render, screen } from '@testing-library/react'
import { describe, it, expect } from 'vitest'
import { CalendarLocalTime, CalendarZoneNote, localTimeLabel } from '@/components/calendar/sala/CalendarLocalTime'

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
  it('cambia la hora de Madrid por la de la zona al montar, con el día si cambia, en un <time> con el instante', async () => {
    render(
      <CalendarLocalTime id="hora" at={AT} day="2026-12-14" locale="es" timeZone="Asia/Tokyo">
        23:30 (hora de Madrid)
      </CalendarLocalTime>
    )
    const time = await screen.findByText('martes 15, 07:30')
    expect(time.tagName).toBe('TIME')
    expect(time).toHaveAttribute('datetime', AT)
    expect(time).toHaveAttribute('id', 'hora')
    expect(time).toHaveAttribute('data-calendar-time', 'local')
  })
})

describe('CalendarZoneNote', () => {
  const template = 'Las horas están en tu zona horaria ({zone}); los días, en hora de Madrid.'

  it('fuera de Madrid: dice en qué zona van las horas', async () => {
    render(<CalendarZoneNote template={template} locale="es" timeZone="Asia/Tokyo" />)
    expect(await screen.findByText(/^Las horas están en tu zona horaria \(.*Japón.*\); los días, en hora de Madrid\.$/)).toBeInTheDocument()
  })

  it('en Madrid: nada', () => {
    const { container } = render(<CalendarZoneNote template={template} locale="es" timeZone="Europe/Madrid" />)
    expect(container).toBeEmptyDOMElement()
  })
})
