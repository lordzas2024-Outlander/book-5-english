// Filters used inside a unit: by block of the book (derived from the exercise's
// `source` text) and by kind of exercise.
export type TypeFilter = 'all' | 'choice' | 'gap'
export const ALL_BLOCKS = 'all'

type Filterable = { source?: string; type: 'choice' | 'gap' }

export function exerciseBlock(source?: string): string {
  if (!source) return 'Otros'
  if (/^Fotocopias?/i.test(source)) return 'Fotocopias'
  if (/Revise and Check/i.test(source)) {
    if (/understand this text/i.test(source)) return 'Reading'
    if (/Vocabulary/i.test(source)) return 'Vocabulary'
    if (/Grammar/i.test(source)) return 'Grammar'
    return 'Revise and Check'
  }
  if (/Grammar Bank/i.test(source)) return 'Grammar Bank'
  if (/Entry Checker/i.test(source)) return 'Entry Checker'
  if (/^Workbook/i.test(source)) return 'Workbook'
  if (/^Student/i.test(source)) return 'Student’s Book'
  return 'Otros'
}

// Blocks present in a unit, in the order they first appear.
export function listBlocks(exercises: Filterable[]): string[] {
  return Array.from(new Set(exercises.map((exercise) => exerciseBlock(exercise.source))))
}

export function filterExercises<T extends Filterable>(
  exercises: T[],
  block: string,
  type: TypeFilter,
): T[] {
  return exercises.filter(
    (exercise) =>
      (block === ALL_BLOCKS || exerciseBlock(exercise.source) === block) &&
      (type === 'all' || exercise.type === type),
  )
}
