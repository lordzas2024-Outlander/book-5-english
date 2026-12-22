import { describe, expect, it } from 'vitest'
import { createProgressBackup, parseProgressBackup } from '@/lib/progressBackup'

describe('progressBackup', () => {
  it('creates a version 1 backup containing the current progress', () => {
    const progress = {
      '2B:wb-2B-1-1': {
        attempts: 2,
        correctAttempts: 1,
        incorrectAttempts: 1,
        pendingReview: true,
      },
    }

    expect(createProgressBackup(progress)).toEqual({
      version: 1,
      progress,
    })
  })

  it('accepts a valid backup', () => {
    const result = parseProgressBackup(
      JSON.stringify({
        version: 1,
        progress: {
          '1A:question': {
            attempts: 1,
            correctAttempts: 1,
            incorrectAttempts: 0,
            pendingReview: false,
          },
        },
      }),
    )

    expect(result.ok).toBe(true)
  })

  it('rejects invalid JSON and invalid progress data', () => {
    expect(parseProgressBackup('{broken').ok).toBe(false)
    expect(
      parseProgressBackup(
        JSON.stringify({
          version: 1,
          progress: {
            question: {
              attempts: 2,
              correctAttempts: 0,
              incorrectAttempts: 0,
            },
          },
        }),
      ).ok,
    ).toBe(false)
  })
})
