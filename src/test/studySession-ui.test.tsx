import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import StudySession from '@/components/StudySession'
import type { StudyItem } from '@/lib/studySession'

afterEach(cleanup)
const firstItem: StudyItem = {
  unitCode: '1A',
  key: 'one',
  exercise: { type: 'gap', question: 'First question', answer: 'hello' },
}
const items: StudyItem[] = [
  firstItem,
  { unitCode: '1B', key: 'two', exercise: { type: 'gap', question: 'Second question', answer: 'world' } },
]

describe('Flujo de sesión', () => {
  it.each(['gap', 'choice'] as const)('comprueba una respuesta vacía de tipo %s como fallo una sola vez', (type) => {
    const record = vi.fn()
    const entry: StudyItem = { unitCode: '1A', key: 'blank', exercise: { type, question: 'Blank question', answer: 'hello', options: ['hello', 'world'] } }
    render(<StudySession items={[entry]} exam={false} onExit={vi.fn()} onRecord={record} />)
    const button = screen.getByRole('button', { name: 'Comprobar respuesta' })
    expect(button).toBeEnabled()
    fireEvent.click(button)
    expect(record).toHaveBeenCalledExactlyOnceWith([{ item: entry, correct: false }])
    expect(screen.getByText('Respuesta correcta: hello')).toBeInTheDocument()
    fireEvent.click(button)
    expect(record).toHaveBeenCalledOnce()
    expect(screen.getByText('0%')).toBeInTheDocument()
  })

  it('Enter acepta espacios como fallo y permite avanzar', () => {
    const record = vi.fn()
    render(<StudySession items={items} exam={false} onExit={vi.fn()} onRecord={record} />)
    const input = screen.getByLabelText('Tu respuesta')
    fireEvent.change(input, { target: { value: '   ' } })
    fireEvent.keyDown(input, { key: 'Enter' })
    expect(record).toHaveBeenCalledExactlyOnceWith([{ item: firstItem, correct: false }])
    fireEvent.keyDown(input, { key: 'Enter' })
    expect(screen.getByRole('heading', { name: 'Second question' })).toBeInTheDocument()
  })

  it('permite entregar el examen vacío sin revelar soluciones antes del final', () => {
    const record = vi.fn()
    render(<StudySession items={items} exam onExit={vi.fn()} onRecord={record} />)
    fireEvent.click(screen.getByRole('button', { name: 'Guardar y siguiente' }))
    expect(record).not.toHaveBeenCalled()
    expect(screen.queryByText(/Respuesta correcta:/)).toBeNull()
    fireEvent.keyDown(screen.getByLabelText('Tu respuesta'), { key: 'Enter' })
    expect(record).toHaveBeenCalledExactlyOnceWith(items.map((item) => ({ item, correct: false })))
    expect(screen.getByText('0%')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Resumen de examen' })).toBeInTheDocument()
  })

  it('no muestra ni registra correcciones del examen hasta entregarlo', () => {
    const record = vi.fn()
    render(<StudySession items={items} exam onExit={vi.fn()} onRecord={record} />)
    fireEvent.change(screen.getByLabelText('Tu respuesta'), { target: { value: 'wrong' } })
    fireEvent.click(screen.getByRole('button', { name: 'Guardar y siguiente' }))
    expect(record).not.toHaveBeenCalled()
    expect(screen.queryByText(/Respuesta correcta:/)).toBeNull()
    expect(screen.queryByRole('button', { name: 'Mostrar pista' })).toBeNull()
    fireEvent.change(screen.getByLabelText('Tu respuesta'), { target: { value: 'world' } })
    fireEvent.click(screen.getByRole('button', { name: 'Entregar examen' }))
    expect(record).toHaveBeenCalledOnce()
    expect(record.mock.calls[0]?.[0].map((entry: { correct: boolean }) => entry.correct)).toEqual([false, true])
    expect(screen.getByText('50%')).toBeInTheDocument()
  })

  it('Enter comprueba una vez y avanza; el repaso contiene solo fallos', () => {
    const record = vi.fn()
    render(<StudySession items={items} exam={false} onExit={vi.fn()} onRecord={record} />)
    const input = screen.getByLabelText('Tu respuesta')
    fireEvent.change(input, { target: { value: 'wrong' } })
    fireEvent.keyDown(input, { key: 'Enter' })
    expect(record).toHaveBeenCalledOnce()
    fireEvent.keyDown(input, { key: 'Enter' })
    expect(screen.getByRole('heading', { name: 'Second question' })).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Tu respuesta'), { target: { value: 'world' } })
    fireEvent.click(screen.getByRole('button', { name: 'Comprobar respuesta' }))
    fireEvent.click(screen.getByRole('button', { name: 'Ver resumen' }))
    fireEvent.click(screen.getByRole('button', { name: 'Repasar fallos de esta tanda' }))
    expect(screen.getByText('Unidad 1A · Pregunta 1 de 1')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'First question' })).toBeInTheDocument()
  })

  it('Enter ignora repetición, IME y controles enfocados', () => {
    const record = vi.fn()
    render(<StudySession items={items} exam={false} onExit={vi.fn()} onRecord={record} />)
    const input = screen.getByLabelText('Tu respuesta')
    fireEvent.change(input, { target: { value: 'hello' } })

    fireEvent.keyDown(input, { key: 'Enter', repeat: true })
    fireEvent.keyDown(input, { key: 'Enter', isComposing: true })
    expect(record).not.toHaveBeenCalled()

    fireEvent.keyDown(screen.getByTestId('session-submit-button'), { key: 'Enter' })
    fireEvent.keyDown(screen.getByTestId('session-exit-button'), { key: 'Enter' })
    expect(record).not.toHaveBeenCalled()
  })

  it('Enter funciona fuera del main y después de seleccionar una opción', () => {
    const record = vi.fn()
    const choice: StudyItem = {
      unitCode: '1A',
      key: 'choice',
      exercise: { type: 'choice', question: 'Choose', answer: 'hello', options: ['hello', 'world'] },
    }
    render(<StudySession items={[choice]} exam={false} onExit={vi.fn()} onRecord={record} />)

    fireEvent.click(screen.getByTestId('session-option-A'))
    fireEvent.keyDown(document, { key: 'Enter' })
    expect(record).toHaveBeenCalledExactlyOnceWith([{ item: choice, correct: true }])
    fireEvent.keyDown(document, { key: 'Enter' })
    expect(screen.getByText('Resumen de sesión')).toBeInTheDocument()
  })
})