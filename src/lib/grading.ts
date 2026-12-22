export type GapExerciseForGrading = {
  answer: string
  accepted?: string[]
}

export function normalizeGapAnswer(answer: string): string {
  let normalized = answer.trim().toLocaleLowerCase()

  normalized = normalized.replace(/’/g, "'")
  normalized = normalized.replace(/-/g, ' ')
  normalized = normalized.replace(/\s*,\s*/g, ' ')
  normalized = normalized.replace(/\.$/, '')

  return normalized.replace(/\s+/g, ' ').trim()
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
