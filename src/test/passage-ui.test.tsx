import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import EnglishLab from '@/components/EnglishLab'
import StudySession from '@/components/StudySession'
import { gradePassage, isPassage } from '@/lib/passage'
import type { StudyItem } from '@/lib/studySession'
import exercises from '@/data/2A.json'

const expectedAnswers = [
  ['spent', 'used to spend'], ['had died'], ['would cook', 'used to cook', 'cooked'],
  ['would take', 'used to take', 'took'], ['invited', 'had invited'], ['went'],
  ['tried'], ['got up'], ['decided'], ['was sleeping'], ['wanted'], ['had told'],
  ['climbed'], ['saw'], ['had been asking'], ['had refused'], ['heard'], ['realized'],
  ['had got up'], ['was coming'], ['opened'], ['had caught'], ['had forbidden'],
]

const exercise = exercises.find((item) => item.id === 'gb-2A-b-1')
if (!exercise || !('passage' in exercise) || !isPassage(exercise.passage)) {
  throw new Error('Missing 2A-b passage')
}
const passage = exercise.passage
const correctAnswers = passage.blanks.map((blank) => blank.answers[0]!)
const entry: StudyItem = {
  unitCode: '2A',
  key: '2A:gb-2A-b-1',
  exercise: { type: 'gap', question: exercise.question, answer: exercise.answer, passage },
}

beforeEach(() => {
  const values = new Map<string, string>()
  Object.defineProperty(window, 'localStorage', {
    configurable: true,
    value: {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => values.set(key, value),
      clear: () => values.clear(),
    },
  })
})

afterEach(() => {
  cleanup()
  window.localStorage.clear()
})

describe('Grammar Bank 2A-b', () => {
  it('conserva el texto y acepta cada respuesta del archivo proporcionado', () => {
    expect(passage.title).toBe('My earliest memory')
    expect(passage.blanks).toHaveLength(23)
    passage.blanks.forEach((blank, index) => {
      expect(blank.answers).toEqual(expectedAnswers[index])
      blank.answers.forEach((answer) => {
        const answers = [...correctAnswers]
        answers[index] = answer
        expect(gradePassage(passage, answers).every(Boolean)).toBe(true)
      })
    })
    expect(gradePassage(passage, [])[0]).toBe(false)
  })

  it('muestra los 23 huecos y guarda cada resultado con su identificador anterior', () => {
    const progress = Object.fromEntries(exercises
      .filter((item) => item.id !== exercise.id && 'id' in item && item.id)
      .map((item) => [`2A:${item.id}`, { attempts: 1, correctAttempts: 1, incorrectAttempts: 0, pendingReview: false }]))
    progress['2A:gb-2A-b-1'] = { attempts: 1, correctAttempts: 1, incorrectAttempts: 0, pendingReview: false }
    progress['2A:gb-2A-b-23'] = { attempts: 1, correctAttempts: 0, incorrectAttempts: 1, pendingReview: true }
    window.localStorage.setItem('english-lab-progress', JSON.stringify(progress))
    render(<EnglishLab />)
    expect(screen.queryByTestId('unit-card-ejercicio_2A_b')).not.toBeInTheDocument()
    fireEvent.click(screen.getByTestId('unit-continue-button-2A'))
    const card = screen.getByTestId('exercise-card')
    expect(within(card).getAllByRole('textbox')).toHaveLength(23)
    expect(within(card).getByText(passage.title)).toBeInTheDocument()
    passage.paragraphs.forEach((paragraph) => {
      expect(card.textContent).toContain(paragraph.replace(/\{\d+\}/g, ''))
    })
    correctAnswers.forEach((answer, index) => {
      fireEvent.change(screen.getByLabelText(`Hueco ${index + 1}`), {
        target: { value: index === 0 ? 'used to spend' : index === 22 ? '' : answer },
      })
    })
    const check = screen.getByTestId('exercise-check-button')
    fireEvent.click(check)
    expect(check).toBeDisabled()
    expect(screen.getByLabelText('Hueco 1')).toHaveClass('border-emerald-500')
    expect(screen.getByLabelText('Hueco 23')).toHaveClass('border-rose-500')
    expect(screen.getByLabelText('Hueco 23')).toHaveAttribute('readonly')
    const saved = JSON.parse(window.localStorage.getItem('english-lab-progress')!)
    expect(saved['2A:gb-2A-b-1']).toMatchObject({ attempts: 2, correctAttempts: 2, pendingReview: false })
    expect(saved['2A:gb-2A-b-23']).toMatchObject({ attempts: 2, incorrectAttempts: 2, pendingReview: true })
    fireEvent.click(check)
    expect(JSON.parse(window.localStorage.getItem('english-lab-progress')!)['2A:gb-2A-b-1'].attempts).toBe(2)
  })

  it('corrige los huecos en la sesión normal sin registrar dos veces', () => {
    const record = vi.fn()
    render(<StudySession items={[entry]} exam={false} onExit={vi.fn()} onRecord={record} />)
    correctAnswers.forEach((answer, index) => {
      fireEvent.change(screen.getByLabelText(`Hueco ${index + 1}`), { target: { value: answer } })
    })
    const check = screen.getByRole('button', { name: 'Comprobar respuesta' })
    fireEvent.click(check)
    expect(record.mock.calls[0]![0][0].gapResults).toEqual(Array(23).fill(true))
    expect(screen.getByText('¡Correcto!')).toBeInTheDocument()
    fireEvent.click(check)
    expect(record).toHaveBeenCalledOnce()
  })

  it('no muestra ni registra correcciones antes de entregar el examen', () => {
    const record = vi.fn()
    render(<StudySession items={[entry]} exam onExit={vi.fn()} onRecord={record} />)
    expect(screen.getAllByRole('textbox')).toHaveLength(23)
    fireEvent.change(screen.getByLabelText('Hueco 1'), { target: { value: 'used to spend' } })
    expect(record).not.toHaveBeenCalled()
    expect(screen.queryByText(/had forbidden/)).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Entregar examen' }))
    expect(record).toHaveBeenCalledOnce()
    expect(record.mock.calls[0]![0][0].gapResults).toEqual([true, ...Array(22).fill(false)])
    expect(screen.getByText(/had forbidden/)).toBeInTheDocument()
  })
})
