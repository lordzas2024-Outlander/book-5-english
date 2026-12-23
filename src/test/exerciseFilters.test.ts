import { describe, expect, it } from 'vitest'
import { ALL_BLOCKS, exerciseBlock, filterExercises, listBlocks } from '@/lib/exerciseFilters'

const exercises = [
  { id: 1, type: 'gap' as const, source: 'Student’s Book, Grammar Bank 3A, ej. a' },
  { id: 2, type: 'choice' as const, source: 'Student’s Book, Entry Checker 3A, ej. a' },
  { id: 3, type: 'gap' as const, source: 'Student’s Book, Entry Checker 3A, ej. b' },
  { id: 4, type: 'choice' as const, source: 'Workbook 3A, Vocabulary, ej. a' },
  { id: 5, type: 'choice' as const, source: 'Student’s Book 3A, Grammar & Vocabulary get, ej. a' },
]

describe('exercise filters', () => {
  it('names the block of the book each exercise comes from', () => {
    expect(exercises.map((exercise) => exerciseBlock(exercise.source))).toEqual([
      'Grammar Bank', 'Entry Checker', 'Entry Checker', 'Workbook', 'Student’s Book',
    ])
    expect(exerciseBlock('Student’s Book, 1&2 Revise and Check, p.26, Grammar a')).toBe('Grammar')
    expect(exerciseBlock('Student’s Book, 1&2 Revise and Check, p.26, Vocabulary b')).toBe('Vocabulary')
    expect(exerciseBlock('Fotocopia 1B Grammar, discourse markers (1): linkers, ej. a')).toBe('Fotocopias')
  })

  it('lists each block once, in book order', () => {
    expect(listBlocks(exercises)).toEqual(['Grammar Bank', 'Entry Checker', 'Workbook', 'Student’s Book'])
  })

  it('keeps only the chosen block and kind of exercise', () => {
    expect(filterExercises(exercises, 'Entry Checker', 'all').map((e) => e.id)).toEqual([2, 3])
    expect(filterExercises(exercises, ALL_BLOCKS, 'choice').map((e) => e.id)).toEqual([2, 4, 5])
    expect(filterExercises(exercises, 'Entry Checker', 'gap').map((e) => e.id)).toEqual([3])
    expect(filterExercises(exercises, ALL_BLOCKS, 'all')).toHaveLength(5)
  })
})
