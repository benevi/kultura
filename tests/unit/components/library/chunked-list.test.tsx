/** Bibliotecas grandes: se pinta por tandas y el foco pasa a lo nuevo. */
import { fireEvent, render, screen } from '@testing-library/react'
import { describe, it, expect } from 'vitest'
import { useChunkedList } from '@/components/library/useChunkedList'

function List({ items }: { items: number[] }) {
  const { ref, visible, hasMore, showMore } = useChunkedList(items, 3)
  return (
    <div ref={ref}>
      <ul>{visible.map((n) => <li key={n}><a href={`/${n}`}>{n}</a></li>)}</ul>
      {hasMore ? <button onClick={showMore}>más</button> : null}
    </div>
  )
}

describe('useChunkedList', () => {
  it('enseña una tanda, luego otra, y quita el botón al llegar al final', () => {
    render(<List items={[1, 2, 3, 4, 5]} />)
    expect(screen.getAllByRole('link')).toHaveLength(3)
    fireEvent.click(screen.getByRole('button', { name: 'más' }))
    expect(screen.getAllByRole('link')).toHaveLength(5)
    expect(screen.getByRole('link', { name: '4' })).toHaveFocus()
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('una lista corta sale entera y sin botón', () => {
    render(<List items={[1, 2]} />)
    expect(screen.queryByRole('button')).toBeNull()
  })
})
