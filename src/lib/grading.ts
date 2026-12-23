export type GapExerciseForGrading = {
  answer: string
  accepted?: string[]
  text?: string
}

export function normalizeGapAnswer(answer: string): string {
  let normalized = answer.trim().toLocaleLowerCase()

  normalized = normalized.replace(/’/g, "'")
  normalized = normalized.replace(/-/g, ' ')
  normalized = normalized.replace(/\s*,\s*/g, ' ')
  normalized = normalized.replace(/\.$/, '')

  return normalized.replace(/\s+/g, ' ').trim()
}

// "Right or wrong?" items mark the phrase to judge with [brackets]. Writing the
// whole sentence with that phrase corrected (or unchanged when it was right)
// counts as much as writing the phrase alone.
function isFullSentenceCorrect(
  exercise: GapExerciseForGrading,
  answer: string,
): boolean {
  const text = exercise.text
  if (!text || !/\[[^\]]+\]/.test(text)) return false
  const clean = (value: string) => normalizeGapAnswer(value).replace(/[.?!]+$/, '').trim()
  const given = clean(answer)
  if (normalizeGapAnswer(exercise.answer) === 'right') {
    return clean(text.replace(/[[\]]/g, '')) === given
  }
  return [exercise.answer, ...(exercise.accepted ?? [])].some(
    (accepted) => clean(text.replace(/\[[^\]]+\]/, () => accepted)) === given,
  )
}

export function isGapAnswerCorrect(
  exercise: GapExerciseForGrading,
  answer: string,
): boolean {
  const normalizedAnswer = normalizeGapAnswer(answer)
  const acceptedAnswers = [exercise.answer, ...(exercise.accepted ?? [])]

  if (
    acceptedAnswers.some(
      (accepted) => normalizeGapAnswer(accepted) === normalizedAnswer,
    )
  ) {
    return true
  }

  if (isFullSentenceCorrect(exercise, answer)) return true

  if (exercise.accepted && exercise.accepted.length > 0) {
    const canonicalHasComma = exercise.answer.includes(',')
    const separatorRegex = canonicalHasComma
      ? /\s*(?:\/|\bor\b)\s*/i
      : /\s*(?:\/|\bor\b|,)\s*/i

    const parts = answer
      .split(separatorRegex)
      .map((part) => normalizeGapAnswer(part))
      .filter(Boolean)

    if (parts.length > 1) {
      const normalizedAccepted = acceptedAnswers.map(normalizeGapAnswer)
      const allPartsValid = parts.every((part) =>
        normalizedAccepted.includes(part),
      )
      if (allPartsValid) {
        return true
      }
    }
  }

  return false
}
