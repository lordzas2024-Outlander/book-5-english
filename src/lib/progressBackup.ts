export type BackedUpExerciseProgress = {
  attempts: number
  correctAttempts: number
  incorrectAttempts: number
  pendingReview?: boolean
}

export type ProgressBackup = {
  version: 1
  progress: Record<string, BackedUpExerciseProgress>
}

function isExerciseProgress(value: unknown): value is BackedUpExerciseProgress {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false

  const progress = value as Partial<Record<keyof BackedUpExerciseProgress, unknown>>
  const { attempts, correctAttempts, incorrectAttempts, pendingReview } = progress

  return (
    typeof attempts === 'number' &&
    Number.isInteger(attempts) &&
    attempts >= 0 &&
    typeof correctAttempts === 'number' &&
    Number.isInteger(correctAttempts) &&
    correctAttempts >= 0 &&
    typeof incorrectAttempts === 'number' &&
    Number.isInteger(incorrectAttempts) &&
    incorrectAttempts >= 0 &&
    correctAttempts + incorrectAttempts === attempts &&
    (pendingReview === undefined || typeof pendingReview === 'boolean')
  )
}

export function createProgressBackup(
  progress: Record<string, BackedUpExerciseProgress>,
): ProgressBackup {
  return {
    version: 1,
    progress,
  }
}

export function parseProgressBackup(text: string):
  | { ok: true; backup: ProgressBackup }
  | { ok: false; message: string } {
  let parsed: unknown

  try {
    parsed = JSON.parse(text)
  } catch {
    return {
      ok: false,
      message: 'El archivo no contiene JSON válido.',
    }
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return {
      ok: false,
      message: 'El archivo no tiene la estructura de una copia de progreso válida.',
    }
  }

  const backup = parsed as { version?: unknown; progress?: unknown }
  if (backup.version !== 1) {
    return {
      ok: false,
      message: 'La versión de la copia de progreso no es compatible.',
    }
  }

  if (
    !backup.progress ||
    typeof backup.progress !== 'object' ||
    Array.isArray(backup.progress)
  ) {
    return {
      ok: false,
      message: 'El archivo no contiene un progreso válido.',
    }
  }

  const progressEntries = Object.entries(backup.progress)
  if (!progressEntries.every(([key, value]) => key.length > 0 && isExerciseProgress(value))) {
    return {
      ok: false,
      message: 'El archivo contiene datos de progreso inválidos.',
    }
  }

  return {
    ok: true,
    backup: {
      version: 1,
      progress: backup.progress as Record<string, BackedUpExerciseProgress>,
    },
  }
}
