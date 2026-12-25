import { isGapAnswerCorrect } from './grading'

export type Passage = {
  title: string
  paragraphs: string[]
  blanks: { id: string; answers: string[] }[]
}

export function isPassage(value: unknown): value is Passage {
  if (!value || typeof value !== 'object') return false
  const passage = value as Partial<Passage>
  if (
    typeof passage.title !== 'string' ||
    !Array.isArray(passage.paragraphs) ||
    !passage.paragraphs.every((paragraph) => typeof paragraph === 'string') ||
    !Array.isArray(passage.blanks) ||
    !passage.blanks.length ||
    !passage.blanks.every((blank) =>
      blank && typeof blank.id === 'string' && Array.isArray(blank.answers) &&
      blank.answers.length > 0 && blank.answers.every((answer) => typeof answer === 'string' && answer.trim()),
    )
  ) return false

  const markers = passage.paragraphs.flatMap((paragraph) =>
    Array.from(paragraph.matchAll(/\{(\d+)\}/g), (match) => Number(match[1])),
  )
  return markers.length === passage.blanks.length &&
    markers.every((marker, index) => marker === index + 1) &&
    new Set(passage.blanks.map((blank) => blank.id)).size === passage.blanks.length
}

export function gradePassage(passage: Passage, answers: string[]): boolean[] {
  return passage.blanks.map((blank, index) =>
    (answers[index] ?? '').trim() !== '' &&
    isGapAnswerCorrect({ answer: blank.answers[0]!, accepted: blank.answers.slice(1) }, answers[index] ?? ''),
  )
}
