import { describe, expect, it } from 'vitest'
import { isGapAnswerCorrect, normalizeGapAnswer } from '@/lib/grading'

describe('normalizeGapAnswer', () => {
  it('ignores case and extra whitespace', () => {
    expect(normalizeGapAnswer('  HELLO   WORLD  ')).toBe('hello world')
  })

  it('treats curly and straight apostrophes equally', () => {
    expect(normalizeGapAnswer('it’s')).toBe(normalizeGapAnswer("it's"))
  })

  it('treats hyphen and space equally in compound words', () => {
    expect(normalizeGapAnswer('full-time')).toBe(normalizeGapAnswer('full time'))
  })

  it('ignores a final period and spaces before commas', () => {
    expect(normalizeGapAnswer('one  , two.')).toBe(normalizeGapAnswer('one,two'))
  })
})

describe('isGapAnswerCorrect', () => {
  it('accepts two-gap answers with or without a comma', () => {
    const exercise = { answer: 'went, home' }

    expect(isGapAnswerCorrect(exercise, 'went, home')).toBe(true)
    expect(isGapAnswerCorrect(exercise, 'went home')).toBe(true)
  })

  it('does not accept a similar but different answer', () => {
    const exercise = { answer: 'full-time' }

    expect(isGapAnswerCorrect(exercise, 'full-timer')).toBe(false)
  })

  it('accepts a variant listed in accepted', () => {
    const exercise = {
      answer: 'cannot',
      accepted: ["can't", 'can not'],
    }

    expect(isGapAnswerCorrect(exercise, "CAN’T")).toBe(true)
  })

  it('accepts multiple listed answers separated by slash or "or"', () => {
    const exercise = {
      answer: 'went, home',
      accepted: ['went', 'home'],
    }

    expect(isGapAnswerCorrect(exercise, 'went / home')).toBe(true)
    expect(isGapAnswerCorrect(exercise, 'went or home')).toBe(true)
  })

  it('accepts multiple valid answer key variants written together', () => {
    const exercise = {
      answer: 'in order to',
      accepted: ['so as to'],
    }

    expect(isGapAnswerCorrect(exercise, 'in order to, so as to')).toBe(true)
    expect(isGapAnswerCorrect(exercise, 'in order to / so as to')).toBe(true)
    expect(isGapAnswerCorrect(exercise, 'in order to or so as to')).toBe(true)
    expect(isGapAnswerCorrect(exercise, 'so as to, in order to')).toBe(true)
    expect(isGapAnswerCorrect(exercise, 'in order to')).toBe(true)
    expect(isGapAnswerCorrect(exercise, 'so as to')).toBe(true)
    expect(isGapAnswerCorrect(exercise, 'in order to, because')).toBe(false)
  })

  it('accepts comma-separated alternatives when the canonical answer has no comma', () => {
    const exercise = {
      answer: 'go',
      accepted: ['went', 'gone'],
    }

    expect(isGapAnswerCorrect(exercise, 'went, gone')).toBe(true)
  })

  it('rejects a multiple answer containing an unlisted term', () => {
    const exercise = {
      answer: 'went',
      accepted: ['go', 'gone'],
    }

    expect(isGapAnswerCorrect(exercise, 'go / away')).toBe(false)
  })
})
