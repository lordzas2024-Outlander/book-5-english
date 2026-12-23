import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

type FotocopiaExercise = {
  id?: string
  unit: string
  type: 'choice' | 'gap'
  example?: boolean
  accepted?: string[]
  struck?: string[]
}

describe('Fotocopias data', () => {
  it('loads 72 valid exercises without duplicate ids', () => {
    const raw = readFileSync(join(process.cwd(), 'src', 'data', 'fotocopias.json'), 'utf8')
    const exercises = JSON.parse(raw) as FotocopiaExercise[]

    expect(exercises).toHaveLength(72)
    expect(exercises.every((exercise) => exercise.unit === 'FOTOCOPIAS')).toBe(true)
    expect(exercises.every((exercise) => exercise.type === 'choice' || exercise.type === 'gap')).toBe(true)

    const ids = exercises.map((exercise) => exercise.id).filter((id): id is string => typeof id === 'string')
    expect(ids).toHaveLength(72)
    expect(new Set(ids).size).toBe(ids.length)
  })
})
