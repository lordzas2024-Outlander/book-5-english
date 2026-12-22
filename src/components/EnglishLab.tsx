import { useRef, useState, type ReactNode } from 'react'
import { isGapAnswerCorrect } from '@/lib/grading'
import { createProgressBackup, parseProgressBackup } from '@/lib/progressBackup'
import StudySession from './StudySession'
import { createStudyQueue, getStudyHint, type StudyItem } from '@/lib/studySession'
import { unitLabel } from '@/lib/unitNames'

type ChoiceExercise = {
  unit: string
  type: 'choice'
  question: string
  options: string[]
  answer: string
  id?: string
  source?: string
  explanation?: string
  struck?: string[]
  example?: boolean
}

type GapExercise = {
  unit: string
  type: 'gap'
  question: string
  text: string
  answer: string
  accepted?: string[]
  id?: string
  source?: string
  explanation?: string
  struck?: string[]
  example?: boolean
}

type Exercise = ChoiceExercise | GapExercise

type UnitData = {
  code: string
  exercises: Exercise[]
  error: string | null
  accent: string
}

type ReviewExercise = {
  unit: UnitData
  exercise: Exercise
  index: number
}

type ExerciseProgress = {
  attempts: number
  correctAttempts: number
  incorrectAttempts: number
  pendingReview: boolean
}

type ProgressLoadResult = {
  progress: Record<string, ExerciseProgress>
  warning: string | null
}

const progressStorageKey = 'english-lab-progress'

const accentPalette = [
  'from-[#e7a78a] to-[#ca7359]',
  'from-[#9db5a5] to-[#668773]',
  'from-[#9faad1] to-[#6978a8]',
  'from-[#d2b57b] to-[#aa8447]',
]

type LooseFields = Partial<Record<'accepted' | 'answer' | 'example' | 'explanation' | 'id' | 'options' | 'pendingReview' | 'question' | 'source' | 'struck' | 'text' | 'type' | 'unit' | 'attempts' | 'correctAttempts' | 'incorrectAttempts', unknown>>

const unitFiles = import.meta.glob('../data/*.json', {
  eager: true,
  query: '?raw',
  import: 'default',
}) as Record<string, string>

function isChoiceExercise(value: unknown, unit: string): value is ChoiceExercise {
  if (!value || typeof value !== 'object') return false
  const exercise = value as LooseFields

  return (
    exercise.unit === unit &&
    exercise.type === 'choice' &&
    typeof exercise.question === 'string' &&
    Array.isArray(exercise.options) &&
    exercise.options.every((option) => typeof option === 'string') &&
    typeof exercise.answer === 'string' &&
    (exercise.id === undefined || typeof exercise.id === 'string') &&
    (exercise.source === undefined || typeof exercise.source === 'string') &&
    (exercise.explanation === undefined || typeof exercise.explanation === 'string') &&
    (exercise.struck === undefined ||
      (Array.isArray(exercise.struck) &&
        exercise.struck.every((item) => typeof item === 'string'))) &&
    (exercise.example === undefined || typeof exercise.example === 'boolean')
  )
}

function isGapExercise(value: unknown, unit: string): value is GapExercise {
  if (!value || typeof value !== 'object') return false
  const exercise = value as LooseFields

  return (
    exercise.unit === unit &&
    exercise.type === 'gap' &&
    typeof exercise.question === 'string' &&
    typeof exercise.text === 'string' &&
    typeof exercise.answer === 'string' &&
    (exercise.accepted === undefined ||
      (Array.isArray(exercise.accepted) &&
        exercise.accepted.every((answer) => typeof answer === 'string'))) &&
    (exercise.id === undefined || typeof exercise.id === 'string') &&
    (exercise.source === undefined || typeof exercise.source === 'string') &&
    (exercise.explanation === undefined || typeof exercise.explanation === 'string') &&
    (exercise.struck === undefined ||
      (Array.isArray(exercise.struck) &&
        exercise.struck.every((item) => typeof item === 'string'))) &&
    (exercise.example === undefined || typeof exercise.example === 'boolean')
  )
}

function renderStruckText(text: string, struck: string[] = []): ReactNode {
  const terms = struck.filter((term) => term.length > 0)
  if (terms.length === 0) return text

  const expression = new RegExp(
    `(${terms
      .sort((a, b) => b.length - a.length)
      .map((term) => term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
      .join('|')})`,
    'gi',
  )
  const struckTerms = new Set(terms.map((term) => term.toLocaleLowerCase()))

  return text.split(expression).map((part, index) =>
    struckTerms.has(part.toLocaleLowerCase()) ? (
      <del key={`${part}-${index}`} className="text-[#27332e]/40">
        {part}
      </del>
    ) : (
      part
    ),
  )
}

function naturalUnitCompare(a: UnitData, b: UnitData) {
  const matchA = a.code.match(/^(\d+)(.*)$/)
  const matchB = b.code.match(/^(\d+)(.*)$/)

  if (!matchA || !matchB) return a.code.localeCompare(b.code)

  const numberDifference = Number(matchA[1]) - Number(matchB[1])
  return numberDifference !== 0
    ? numberDifference
    : (matchA[2] ?? '').localeCompare(matchB[2] ?? '', undefined, { numeric: true })
}

function loadUnits(): UnitData[] {
  return Object.entries(unitFiles)
    .map(([path, rawContent], index) => {
      const code = path.split('/').pop()?.replace(/\.json$/, '') ?? ''

      try {
        const parsed: unknown = JSON.parse(rawContent)

        if (!Array.isArray(parsed)) {
          return {
            code,
            exercises: [],
            error: 'Archivo mal formado',
            accent: accentPalette[index % accentPalette.length] ?? '',
          }
        }

        const valid = parsed.every(
          (exercise) => isChoiceExercise(exercise, code) || isGapExercise(exercise, code),
        )

        if (!valid) {
          return {
            code,
            exercises: [],
            error: 'Archivo mal formado',
            accent: accentPalette[index % accentPalette.length] ?? '',
          }
        }

        return {
          code,
          exercises: parsed as Exercise[],
          error: null,
          accent: accentPalette[index % accentPalette.length] ?? '',
        }
      } catch {
        return {
          code,
          exercises: [],
          error: 'Archivo mal formado',
          accent: accentPalette[index % accentPalette.length] ?? '',
        }
      }
    })
    .filter((unit) => unit.code.length > 0)
    .sort(naturalUnitCompare)
}

const units = loadUnits()

function exerciseProgressKey(unit: UnitData, exercise: Exercise) {
  return `${unit.code}:${exercise.id ?? exercise.question}`
}

function isExerciseProgress(
  value: unknown,
): value is Omit<ExerciseProgress, 'pendingReview'> & { pendingReview?: boolean } {
  if (!value || typeof value !== 'object') return false
  const progress = value as LooseFields
  const { attempts, correctAttempts, incorrectAttempts } = progress

  return (
    typeof attempts === 'number' &&
    typeof correctAttempts === 'number' &&
    typeof incorrectAttempts === 'number' &&
    Number.isInteger(attempts) &&
    Number.isInteger(correctAttempts) &&
    Number.isInteger(incorrectAttempts) &&
    attempts >= 0 &&
    correctAttempts >= 0 &&
    incorrectAttempts >= 0 &&
    correctAttempts + incorrectAttempts === attempts &&
    (progress.pendingReview === undefined || typeof progress.pendingReview === 'boolean')
  )
}

function loadProgress(): ProgressLoadResult {
  try {
    const storedProgress = window.localStorage.getItem(progressStorageKey)
    if (!storedProgress) return { progress: {}, warning: null }

    const parsed: unknown = JSON.parse(storedProgress)
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new Error('Stored progress is not an object')
    }

    const progress: Record<string, ExerciseProgress> = {}
    for (const [key, value] of Object.entries(parsed)) {
      if (isExerciseProgress(value)) {
        progress[key] = {
          ...value,
          pendingReview:
            value.pendingReview ?? (value.incorrectAttempts > 0 && value.correctAttempts === 0),
        }
      }
    }

    return { progress, warning: null }
  } catch (error) {
    console.error('Could not load saved progress.', error)
    return {
      progress: {},
      warning: 'No se pudo leer el progreso guardado. Puedes seguir usando la aplicación.',
    }
  }
}

function getPendingReviewExercises(
  availableUnits: UnitData[],
  progress: Record<string, ExerciseProgress>,
): ReviewExercise[] {
  return availableUnits.flatMap((unit) =>
    unit.exercises.flatMap((exercise, index) =>
      !exercise.example && progress[exerciseProgressKey(unit, exercise)]?.pendingReview
        ? [{ unit, exercise, index }]
        : [],
    ),
  )
}

function ArrowIcon({ direction = 'right' }: { direction?: 'left' | 'right' }) {
  return (
    <svg
      aria-hidden="true"
      className={`h-5 w-5 ${direction === 'left' ? 'rotate-180' : ''}`}
      fill="none"
      viewBox="0 0 24 24"
      stroke="currentColor"
      strokeWidth="1.8"
    >
      <path strokeLinecap="round" strokeLinejoin="round" d="M5 12h14m-5-5 5 5-5 5" />
    </svg>
  )
}

export default function App() {
  const [selectedUnit, setSelectedUnit] = useState<UnitData | null>(null)
  const [selectedAnswer, setSelectedAnswer] = useState('')
  const [exerciseIndex, setExerciseIndex] = useState(0)
  const [submittedResult, setSubmittedResult] = useState<boolean | null>(null)
  const [savedProgress, setSavedProgress] = useState(loadProgress)
  const [isReviewMode, setIsReviewMode] = useState(false)
  const [reviewQueue, setReviewQueue] = useState<ReviewExercise[]>([])
  const [session, setSession] = useState<{ items: StudyItem[]; exam: boolean } | null>(null)
  const [hintLevel, setHintLevel] = useState(0)
  const exerciseMainRef = useRef<HTMLElement>(null)
  const importFileInputRef = useRef<HTMLInputElement>(null)
  const { progress, warning: storageWarning } = savedProgress
  const pendingReviewCount = getPendingReviewExercises(units, progress).length

  const saveProgress = (nextProgress: Record<string, ExerciseProgress>) => {
    try {
      window.localStorage.setItem(progressStorageKey, JSON.stringify(nextProgress))
      setSavedProgress({ progress: nextProgress, warning: null })
    } catch (error) {
      console.error('Could not save progress.', error)
      setSavedProgress({
        progress: nextProgress,
        warning: 'No se pudo guardar el progreso. La aplicación seguirá funcionando.',
      })
    }
  }

  const openUnit = (unit: UnitData, startIndex = 0) => {
    setHintLevel(0)
    setIsReviewMode(false)
    setReviewQueue([])
    setSelectedUnit(unit)
    setSelectedAnswer('')
    setSubmittedResult(null)
    setExerciseIndex(startIndex)
  }

  const openErrorReview = () => {
    setHintLevel(0)
    const pendingExercises = getPendingReviewExercises(units, progress)
    const firstPending = pendingExercises[0]
    if (!firstPending) return

    setReviewQueue(pendingExercises)
    setIsReviewMode(true)
    setSelectedUnit(firstPending.unit)
    setSelectedAnswer('')
    setSubmittedResult(null)
    setExerciseIndex(0)
  }

  const backToUnits = () => {
    setSession(null)
    setHintLevel(0)
    setIsReviewMode(false)
    setReviewQueue([])
    setSelectedUnit(null)
    setSelectedAnswer('')
    setExerciseIndex(0)
    setSubmittedResult(null)
  }

  const resetUnit = (unit: UnitData) => {
    if (!window.confirm(`¿Reiniciar el progreso de ${unitLabel(unit.code, 'la unidad')}?`)) return

    saveProgress(
      Object.fromEntries(
        Object.entries(progress).filter(([key]) => !key.startsWith(`${unit.code}:`)),
      ),
    )
  }

  const exportProgress = () => {
    const backup = createProgressBackup(progress)
    const blob = new Blob([JSON.stringify(backup, null, 2)], {
      type: 'application/json',
    })
    const downloadUrl = URL.createObjectURL(blob)
    const date = new Intl.DateTimeFormat('en-CA', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    })
      .format(new Date())
      .replaceAll('/', '-')
    const link = document.createElement('a')

    link.href = downloadUrl
    link.download = `progreso-english-lab-${date}.json`
    document.body.appendChild(link)
    link.click()
    link.remove()
    URL.revokeObjectURL(downloadUrl)
  }

  const importProgress = async (file: File) => {
    try {
      const result = parseProgressBackup(await file.text())
      if (!result.ok) {
        setSavedProgress({
          progress,
          warning: result.message,
        })
        return
      }

      if (!window.confirm('Este archivo sustituirá el progreso actual. ¿Quieres continuar?')) {
        return
      }

      const importedProgress: Record<string, ExerciseProgress> = {}
      for (const [key, value] of Object.entries(result.backup.progress)) {
        importedProgress[key] = {
          ...value,
          pendingReview:
            value.pendingReview ??
            (value.incorrectAttempts > 0 && value.correctAttempts === 0),
        }
      }

      saveProgress(importedProgress)
    } catch (error) {
      console.error('Could not import progress.', error)
      setSavedProgress({
        progress,
        warning: 'No se pudo leer el archivo de progreso.',
      })
    }
  }

  const startSession = (availableUnits: UnitData[], exam = false) => {
    const byUnit = availableUnits.map((unit) => unit.exercises.filter((exercise) => !exercise.example).map((exercise) => ({
      unitCode: unit.code, key: exerciseProgressKey(unit, exercise), exercise,
    })))
    const items: StudyItem[] = []
    for (let index = 0; index < Math.max(0, ...byUnit.map((entries) => entries.length)); index++) {
      for (const entries of byUnit) {
        const entry = entries[index]
        if (entry) items.push(entry)
      }
    }
    // Prefer unanswered exercises; completed exercises remain available for practice.
    items.sort((a, b) => Number((progress[a.key]?.attempts ?? 0) > 0) - Number((progress[b.key]?.attempts ?? 0) > 0))
    setSession({ items: createStudyQueue(items), exam })
  }

  if (session) {
    return <StudySession items={session.items} exam={session.exam} onExit={backToUnits} onRecord={(results) => {
      const nextProgress = { ...progress }
      for (const { item, correct } of results) {
        const previous = nextProgress[item.key] ?? { attempts: 0, correctAttempts: 0, incorrectAttempts: 0, pendingReview: false }
        nextProgress[item.key] = {
          attempts: previous.attempts + 1,
          correctAttempts: previous.correctAttempts + Number(correct),
          incorrectAttempts: previous.incorrectAttempts + Number(!correct),
          pendingReview: !correct,
        }
      }
      saveProgress(nextProgress)
    }} />
  }

  if (!selectedUnit) {
    return (
      <main className="min-h-screen bg-[#f7f4ed] px-5 py-6 text-[#27332e] sm:px-8 lg:px-12">
        <div className="mx-auto max-w-6xl">
          <header className="flex items-center justify-between border-b border-[#27332e]/10 pb-5">
            <button
              type="button"
              aria-label="English Lab home"
              className="flex items-center gap-3 text-left"
              onClick={backToUnits}
            >
              <span className="flex h-11 w-11 items-center justify-center rounded-full bg-[#315c48] text-sm font-bold text-white shadow-sm">
                EL
              </span>
              <span>
                <span className="block text-lg font-semibold leading-tight">English Lab</span>
                <span className="block text-xs text-[#27332e]/55">English File 5</span>
              </span>
            </button>
          </header>

          {storageWarning && (
            <p role="status" className="mt-5 rounded-xl bg-[#fbeeea] px-4 py-3 text-sm text-[#9a4b3d]">
              {storageWarning}
            </p>
          )}

          <section className="pt-10 sm:pt-14">
            <p className="mb-3 text-sm font-semibold uppercase tracking-[0.22em] text-[#a8664e]">
              Choose a unit
            </p>
            <h1 className="max-w-2xl text-4xl font-semibold leading-[1.05] tracking-tight sm:text-5xl">
              What would you like to practise today?
            </h1>

            <div className="mt-7 flex flex-wrap items-center gap-4">
              <button type="button" className="study-button" onClick={() => startSession(units)}>Sesión rápida · 10 ejercicios</button>
              <button
                type="button"
                onClick={openErrorReview}
                disabled={pendingReviewCount === 0}
                className="rounded-full bg-[#9a4b3d] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#803d32] disabled:cursor-not-allowed disabled:opacity-50"
              >
                Repaso de errores ({pendingReviewCount})
              </button>
              {pendingReviewCount === 0 && (
                <p role="status" className="text-sm text-[#27332e]/65">
                  No tienes errores pendientes
                </p>
              )}
            </div>

            <section
              aria-labelledby="backup-heading"
              className="mt-9 rounded-[1.5rem] border border-[#27332e]/10 bg-white/70 p-5"
            >
              <h2 id="backup-heading" className="text-lg font-semibold">
                Copia de seguridad
              </h2>
              <div className="mt-4 flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={exportProgress}
                  className="rounded-full bg-[#315c48] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#244735]"
                >
                  Exportar progreso
                </button>
                <button
                  type="button"
                  onClick={() => importFileInputRef.current?.click()}
                  className="rounded-full border border-[#315c48]/25 px-5 py-3 text-sm font-semibold text-[#315c48] transition hover:bg-[#edf5f0]"
                >
                  Importar progreso
                </button>
                <input
                  ref={importFileInputRef}
                  type="file"
                  accept=".json,application/json"
                  className="hidden"
                  onChange={(event) => {
                    const file = event.target.files?.[0]
                    event.target.value = ''
                    if (file) void importProgress(file)
                  }}
                />
              </div>
            </section>

            <div className="mt-9 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:mt-12 lg:grid-cols-4">
              {units.map((unit, index) => (
                <article
                  key={unit.code}
                  className="relative min-h-72 overflow-hidden rounded-[1.75rem] bg-white text-left shadow-[0_12px_35px_rgba(54,65,58,0.08)]"
                >
                  <div className={`h-36 bg-gradient-to-br ${unit.accent}`}>
                    <div className="absolute left-5 top-5 flex h-12 w-12 items-center justify-center rounded-full border border-white/40 bg-white/90 text-base font-bold text-[#27332e] shadow-sm">
                      {unit.code}
                    </div>
                    <div className="absolute right-5 top-5 text-xs font-semibold text-white/75">
                      0{index + 1}
                    </div>
                    <div className="absolute bottom-5 left-5 right-5 h-px bg-white/25" />
                  </div>
                  <div className="p-5">
                    <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#27332e]/45">
                      {unitLabel(unit.code)}
                    </p>
                    {unit.error ? (
                      <h2 className="mt-2 text-base font-semibold text-[#9a4b3d]">{unit.error}</h2>
                    ) : (
                      <h2 className="mt-2 text-base font-semibold">
                        {unit.exercises.filter((exercise) => !exercise.example).length}{' '}
                        {unit.exercises.filter((exercise) => !exercise.example).length === 1
                          ? 'exercise'
                          : 'exercises'}
                      </h2>
                    )}
                    {!unit.error && (
                      (() => {
                        const trackableExercises = unit.exercises.filter(
                          (exercise) => !exercise.example,
                        )
                        const completed = unit.exercises.reduce(
                          (count, exercise) =>
                            count +
                            Number(
                              !exercise.example &&
                                (progress[exerciseProgressKey(unit, exercise)]?.correctAttempts ??
                                  0) > 0,
                            ),
                          0,
                        )
                        const attempted = trackableExercises.filter(
                          (exercise) =>
                            (progress[exerciseProgressKey(unit, exercise)]?.attempts ?? 0) > 0,
                        ).length
                        const percentage = trackableExercises.length
                          ? Math.round((completed / trackableExercises.length) * 100)
                          : 0
                        const firstUnanswered = unit.exercises.findIndex(
                          (exercise) =>
                            !exercise.example &&
                            (progress[exerciseProgressKey(unit, exercise)]?.attempts ?? 0) === 0,
                        )
                        const firstTrackable = unit.exercises.findIndex(
                          (exercise) => !exercise.example,
                        )
                        const continueIndex =
                          firstUnanswered >= 0
                            ? firstUnanswered
                            : firstTrackable >= 0
                              ? firstTrackable
                              : 0

                        return (
                          <>
                            <div className="mt-4">
                              <div className="mb-2 flex justify-between text-xs font-medium text-[#27332e]/65">
                                <span>{percentage}% acertados</span>
                                <span>{attempted} de {trackableExercises.length} hechos</span>
                              </div>
                              <div
                                role="progressbar"
                                aria-label={`Ejercicios acertados de la unidad ${unit.code}`}
                                aria-valuemin={0}
                                aria-valuemax={trackableExercises.length}
                                aria-valuenow={completed}
                                className="h-2 overflow-hidden rounded-full bg-[#edf3ef]"
                              >
                                <div
                                  className="h-full rounded-full bg-[#4f8068] transition-all"
                                  style={{ width: `${percentage}%` }}
                                />
                              </div>
                            </div>
                            <div className="mt-4 flex gap-2">
                              <button
                                type="button"
                                onClick={() => openUnit(unit, continueIndex)}
                                className="flex flex-1 items-center justify-center gap-2 rounded-full bg-[#315c48] px-3 py-2 text-sm font-semibold text-white transition hover:bg-[#244735] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#315c48]"
                              >
                                Continuar
                                <ArrowIcon />
                              </button>
                              <button
                                type="button"
                                onClick={() => resetUnit(unit)}
                                className="rounded-full border border-[#27332e]/15 px-3 py-2 text-xs font-semibold text-[#27332e]/75 transition hover:bg-[#f7f4ed] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#315c48]"
                              >
                                Reiniciar unidad
                              </button>
                            </div>
                            <div className="study-actions">
                              <button type="button" className="study-button secondary" onClick={() => startSession([unit])}>Sesión de 10</button>
                              <button type="button" className="study-button secondary" onClick={() => startSession([unit], true)}>Modo examen</button>
                            </div>
                          </>
                        )
                      })()
                    )}
                  </div>
                </article>
              ))}
            </div>
          </section>
        </div>
      </main>
    )
  }

  const reviewExercise = isReviewMode ? reviewQueue[exerciseIndex] : null
  const activeUnit = reviewExercise?.unit ?? selectedUnit
  const exercise = isReviewMode ? reviewExercise?.exercise : selectedUnit.exercises[exerciseIndex]
  const exerciseCount = isReviewMode ? reviewQueue.length : selectedUnit.exercises.length
  const trackableExerciseCount = selectedUnit.exercises.filter(
    (item) => !item.example,
  ).length
  const trackableExerciseIndex = selectedUnit.exercises
    .slice(0, exerciseIndex + 1)
    .filter((item) => !item.example).length
  const displayedExerciseIndex = isReviewMode ? exerciseIndex + 1 : trackableExerciseIndex
  const displayedExerciseCount = isReviewMode ? exerciseCount : trackableExerciseCount

  const submitAnswer = () => {
    if (!exercise || exercise.example || submittedResult !== null) return

    const correct = selectedAnswer.trim() !== '' && (
      exercise.type === 'choice'
        ? selectedAnswer === exercise.answer
        : isGapAnswerCorrect(exercise, selectedAnswer))
    const key = exerciseProgressKey(activeUnit, exercise)

    const previous = progress[key] ?? {
      attempts: 0,
      correctAttempts: 0,
      incorrectAttempts: 0,
      pendingReview: false,
    }

    saveProgress({
      ...progress,
      [key]: {
        attempts: previous.attempts + 1,
        correctAttempts: previous.correctAttempts + Number(correct),
        incorrectAttempts: previous.incorrectAttempts + Number(!correct),
        pendingReview: !correct,
      },
    })
    setSubmittedResult(correct)
    exerciseMainRef.current?.focus()
  }

  const goToExercise = (index: number) => {
    setHintLevel(0)
    setExerciseIndex(index)
    setSelectedAnswer('')
    setSubmittedResult(null)
  }

  return (
    <main ref={exerciseMainRef} tabIndex={-1} className="min-h-screen bg-[#f7f4ed] px-5 py-6 text-[#27332e] sm:px-8 lg:px-12" onKeyDown={(event) => {
      if (event.key !== 'Enter' || event.repeat || event.nativeEvent.isComposing || (event.target as HTMLElement).tagName === 'BUTTON') return
      event.preventDefault()
      if (exercise?.example || submittedResult !== null) {
        if (exerciseIndex < exerciseCount - 1) goToExercise(exerciseIndex + 1)
        else backToUnits()
      } else submitAnswer()
    }}>
      <div className="mx-auto max-w-6xl">
        <header className="flex items-center justify-between border-b border-[#27332e]/10 pb-5">
          <button
            type="button"
            onClick={backToUnits}
            className="flex items-center gap-2 rounded-full px-2 py-2 text-sm font-semibold transition hover:bg-white/70"
          >
            <ArrowIcon direction="left" />
            {isReviewMode ? 'Salir del repaso' : 'All units'}
          </button>
          <div className="text-right">
            <span className="block text-sm font-semibold text-[#27332e]/55">
              {isReviewMode ? `Repaso de errores · ${unitLabel(activeUnit.code, '').trim()}` : unitLabel(activeUnit.code)}
            </span>
            {isReviewMode && (
              <span className="text-xs text-[#9a4b3d]">
                {pendingReviewCount}{' '}
                {pendingReviewCount === 1 ? 'error pendiente' : 'errores pendientes'}
              </span>
            )}
          </div>
        </header>

        {storageWarning && (
          <p role="status" className="mt-5 rounded-xl bg-[#fbeeea] px-4 py-3 text-sm text-[#9a4b3d]">
            {storageWarning}
          </p>
        )}

        <section className="mx-auto max-w-3xl py-10 sm:py-16">
          {!isReviewMode && selectedUnit.error ? (
            <div className="rounded-[2rem] bg-white p-10 text-center shadow-[0_16px_45px_rgba(54,65,58,0.09)]">
              <p className="text-2xl font-semibold text-[#9a4b3d]">Archivo mal formado</p>
              <p className="mt-2 text-[#27332e]/60">Revisa el archivo {selectedUnit.code}.json.</p>
            </div>
          ) : !exercise ? (
            <div className="rounded-[2rem] bg-white p-10 text-center shadow-[0_16px_45px_rgba(54,65,58,0.09)]">
              <p className="text-2xl font-semibold">
                {isReviewMode ? 'No tienes errores pendientes' : 'Próximamente'}
              </p>
            </div>
          ) : (
            <div className="rounded-[2rem] bg-white p-6 shadow-[0_16px_45px_rgba(54,65,58,0.09)] sm:p-9">
              <div className="mb-7 flex items-center gap-3">
                <span className={`h-3 w-3 rounded-full bg-gradient-to-br ${activeUnit.accent}`} />
                {exercise.example ? (
                  <span className="rounded-full bg-[#edf5f0] px-3 py-1 text-sm font-semibold text-[#315c48]">
                    Ejemplo del libro
                  </span>
                ) : (
                  <span className="text-sm font-semibold text-[#27332e]/50">
                    Question {displayedExerciseIndex} of {displayedExerciseCount}
                  </span>
                )}
              </div>
              {exercise.source && (
                <p className="mb-2 text-xs text-[#27332e]/50">{exercise.source}</p>
              )}
              <h2 className="text-xl font-semibold leading-relaxed sm:text-2xl">
                {renderStruckText(exercise.question, exercise.struck)}
              </h2>

              {exercise.type === 'choice' ? (
                exercise.example ? (
                  <div className="mt-7 rounded-2xl bg-[#edf5f0] px-4 py-3 text-sm text-[#315c48]">
                    <p className="font-semibold">Respuesta correcta</p>
                    <p className="mt-1">{renderStruckText(exercise.answer, exercise.struck)}</p>
                    {exercise.explanation && (
                      <p className="mt-2 font-normal">{exercise.explanation}</p>
                    )}
                  </div>
                ) : (
                  <div className="mt-7 space-y-3">
                    {exercise.options.map((option, index) => {
                      const isSelected = selectedAnswer === option
                      const isStruck = (exercise.struck ?? []).some(
                        (term) => term.length > 0 && option.toLocaleLowerCase().includes(term.toLocaleLowerCase()),
                      )
                      const showCorrect = submittedResult !== null && option === exercise.answer
                      const showIncorrect = isSelected && submittedResult === false

                      return (
                        <button
                          key={option}
                          type="button"
                          disabled={isStruck || submittedResult !== null}
                          onClick={() => {
                            setSelectedAnswer(option)
                            setSubmittedResult(null)
                          }}
                          className={`flex w-full items-center gap-4 rounded-2xl border px-4 py-4 text-left font-medium transition disabled:cursor-not-allowed ${
                            isStruck
                              ? 'border-[#27332e]/10 bg-[#f7f4ed] text-[#27332e]/40'
                              : showCorrect
                                ? 'border-[#4f8068] bg-[#edf5f0] text-[#315c48]'
                                : showIncorrect
                                  ? 'border-[#c56d5b] bg-[#fbeeea] text-[#9a4b3d]'
                                  : isSelected
                                    ? 'border-[#315c48] bg-[#f4f7f5]'
                                    : 'border-[#27332e]/10 hover:border-[#315c48]/50 hover:bg-[#fafbf9]'
                          }`}
                        >
                          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-current/20 text-sm">
                            {String.fromCharCode(65 + index)}
                          </span>
                          <span>{renderStruckText(option, exercise.struck)}</span>
                        </button>
                      )
                    })}
                  </div>
                )
              ) : (
                <div className="mt-7">
                  <p className="mb-4 text-[#27332e]/70">
                    {renderStruckText(exercise.text, exercise.struck)}
                  </p>
                  {exercise.example ? (
                    <div className="rounded-2xl bg-[#edf5f0] px-4 py-3 text-sm text-[#315c48]">
                      <p className="font-semibold">Respuesta correcta</p>
                      <p className="mt-1">{exercise.answer}</p>
                      {exercise.explanation && (
                        <p className="mt-2 font-normal">{exercise.explanation}</p>
                      )}
                    </div>
                  ) : (
                    <input
                      aria-label="Tu respuesta"
                      readOnly={submittedResult !== null}
                      value={selectedAnswer}
                      onChange={(event) => {
                        setSelectedAnswer(event.target.value)
                        setSubmittedResult(null)
                      }}
                      placeholder="Escribe tu respuesta"
                      className="w-full rounded-2xl border border-[#27332e]/15 bg-[#fafbf9] px-4 py-4 outline-none transition focus:border-[#315c48]"
                    />
                  )}
                </div>
              )}

              {exercise.struck && exercise.struck.length > 0 && (
                <p className="mt-4 text-xs text-[#27332e]/55">
                  Las palabras tachadas ya se usan en los ejemplos del libro
                </p>
              )}

              {exercise.type === 'gap' && !exercise.example && submittedResult === null && (
                <div className="study-actions">
                  <button type="button" className="study-button secondary" disabled={hintLevel >= 2} onClick={() => setHintLevel(hintLevel + 1)}>{hintLevel ? 'Mostrar longitud' : 'Mostrar pista'}</button>
                  {hintLevel > 0 && <p role="status">Pista: {getStudyHint(exercise.answer, hintLevel)}</p>}
                </div>
              )}

              {!exercise.example && submittedResult !== null && (
                <div
                  role="status"
                  className={`mt-6 rounded-2xl px-4 py-3 text-sm font-semibold ${
                    submittedResult ? 'bg-[#edf5f0] text-[#315c48]' : 'bg-[#fbeeea] text-[#9a4b3d]'
                  }`}
                >
                  {submittedResult ? 'Correct — well done!' : 'Not quite. Try again.'}
                  {!submittedResult && (
                    <p className="mt-2">Respuesta correcta: {exercise.answer}</p>
                  )}
                  {exercise.explanation && (
                    <p className="mt-2 text-sm font-normal">{exercise.explanation}</p>
                  )}
                </div>
              )}

              <div className="mt-7 flex flex-wrap items-center justify-between gap-3">
                {!exercise.example && (
                  <button
                    type="button"
                    onClick={submitAnswer}
                    disabled={submittedResult !== null}
                    className="rounded-full bg-[#315c48] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#244735] disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    Comprobar respuesta
                  </button>
                )}
                <div className="flex gap-2">
                  {!exercise.example && !isReviewMode && (
                    <button
                      type="button"
                      onClick={() => goToExercise(Math.max(0, exerciseIndex - 1))}
                      disabled={exerciseIndex === 0}
                      className="rounded-full border border-[#27332e]/15 px-4 py-3 text-sm font-semibold transition hover:bg-[#f7f4ed] disabled:cursor-not-allowed disabled:opacity-45"
                    >
                      Anterior
                    </button>
                  )}
                  {exerciseIndex < exerciseCount - 1 ? (
                    <button
                      type="button"
                      onClick={() => goToExercise(exerciseIndex + 1)}
                      className="flex items-center gap-2 rounded-full border border-[#27332e]/15 px-4 py-3 text-sm font-semibold transition hover:bg-[#f7f4ed]"
                    >
                      Siguiente
                      <ArrowIcon />
                    </button>
                  ) : exercise.example ? (
                    <button
                      type="button"
                      onClick={backToUnits}
                      className="flex items-center gap-2 rounded-full bg-[#315c48] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#244735]"
                    >
                      Siguiente
                      <ArrowIcon />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={backToUnits}
                      className="rounded-full border border-[#27332e]/15 px-4 py-3 text-sm font-semibold transition hover:bg-[#f7f4ed]"
                    >
                      {isReviewMode ? 'Terminar repaso' : 'Unidades'}
                    </button>
                  )}
                </div>
              </div>
              <p className="study-note">Enter para comprobar y volver a pulsar para avanzar.</p>
            </div>
          )}
        </section>
      </div>
    </main>
  )
}
