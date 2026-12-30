import { fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { describe, expect, it } from 'vitest'
import { useFocusBack } from '@/hooks/useFocusBack'

function Editor() {
  const [open, setOpen] = useState(false)
  const opener = useFocusBack<HTMLButtonElement>(open)
  return open ? (
    <button autoFocus onClick={() => setOpen(false)}>Cancelar</button>
  ) : (
    <button ref={opener} onClick={() => setOpen(true)}>Editar</button>
  )
}

describe('useFocusBack', () => {
  it('al cerrar devuelve el foco al botón que abrió; al cargar no lo roba', () => {
    render(<Editor />)
    expect(document.body).toHaveFocus()
    fireEvent.click(screen.getByText('Editar'))
    fireEvent.click(screen.getByText('Cancelar'))
    expect(screen.getByText('Editar')).toHaveFocus()
  })
})
