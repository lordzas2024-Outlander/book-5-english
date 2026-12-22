import { describe, expect, it } from 'vitest'
import { createStudyQueue, checkStudyAnswer, getStudyHint, getStudyScore, type StudyItem } from '@/lib/studySession'

describe('Sesiones de estudio', () => {
  const items: StudyItem[] = Array.from({ length: 14 }, (_, index) => ({
    unitCode: '1A', key: String(index),
    exercise: { type: 'gap', question: 'Complete', answer: 'full-time', example: index === 0 },
  }))
  it('limita la sesión a 10 ejercicios sin ejemplos', () => {
    const queue = createStudyQueue(items)
    expect(queue).toHaveLength(10)
    expect(queue[0]?.key).toBe('1')
    expect(queue.every((item) => !item.exercise.example)).toBe(true)
  })
  it('usa todos los ejercicios si hay menos de 10', () => {
    expect(createStudyQueue(items.slice(0, 4))).toHaveLength(3)
  })
  it('corrige escritura con las variantes admitidas y no acepta vacío', () => {
    expect(checkStudyAnswer(items[1]!.exercise, 'Full time')).toBe(true)
    expect(checkStudyAnswer(items[1]!.exercise, '')).toBe(false)
  })
  it('corrige opciones por la respuesta elegida', () => {
    const exercise = { type: 'choice' as const, question: '?', answer: 'yes' }
    expect(checkStudyAnswer(exercise, 'yes')).toBe(true)
    expect(checkStudyAnswer(exercise, 'no')).toBe(false)
  })
  it('calcula el porcentaje de acierto de la tanda', () => {
    expect(getStudyScore([true, false, true, true])).toBe(75)
    expect(getStudyScore([])).toBe(0)
  })
  it('ofrece primera letra y después longitud sin revelar la solución', () => {
    expect(getStudyHint('take off', 1)).toBe('t… · o…')
    expect(getStudyHint('take off', 2)).toBe('t (4 caracteres) · o (3 caracteres)')
  })
})