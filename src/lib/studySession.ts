import { isGapAnswerCorrect } from './grading'
import type { Passage } from './passage'

export type StudyExercise = {
  type: 'choice' | 'gap'
  question: string
  answer: string
  options?: string[]
  text?: string
  accepted?: string[]
  example?: boolean
  struck?: string[]
  explanation?: string
  source?: string
  passage?: Passage
}

export type StudyItem = { unitCode: string; key: string; exercise: StudyExercise }

export function createStudyQueue(items: StudyItem[]): StudyItem[] {
  return items.filter((item) => !item.exercise.example).slice(0, 10)
}

export function checkStudyAnswer(exercise: StudyExercise, answer: string): boolean {
  return answer.trim() !== '' && (exercise.type === 'choice'
    ? answer === exercise.answer
    : isGapAnswerCorrect(exercise, answer))
}

export function getStudyHint(answer: string, level: number): string {
  return answer.trim().split(/\s+/).map((word) =>
    level > 1 ? `${word.charAt(0)} (${Array.from(word).length} caracteres)` : `${word.charAt(0)}…`,
  ).join(' · ')
}

export function getStudyScore(results: boolean[]): number {
  return results.length ? Math.round(results.filter(Boolean).length / results.length * 100) : 0
}