import { useEffect, useRef, useState, type ReactNode } from 'react'
import { isGapAnswerCorrect } from '@/lib/grading'
import { createProgressBackup, parseProgressBackup } from '@/lib/progressBackup'
import StudySession from './StudySession'
import { createStudyQueue, getStudyHint, type StudyItem } from '@/lib/studySession'
import { compareUnitCodes, unitLabel } from '@/lib/unitNames'
import { unitTheme, type UnitTheme } from '@/lib/unitTheme'
import { ALL_BLOCKS, exerciseBlock, filterExercises, listBlocks, type TypeFilter } from '@/lib/exerciseFilters'
import { gradePassage, isPassage, type Passage } from '@/lib/passage'
import PassageExercise from './PassageExercise'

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
  passage?: Passage
}

type Exercise = ChoiceExercise | GapExercise

type UnitData = {
  code: string
  exercises: Exercise[]
  error: string | null
  accent: UnitTheme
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


type LooseFields = Partial<Record<'accepted' | 'answer' | 'example' | 'explanation' | 'id' | 'options' | 'passage' | 'pendingReview' | 'question' | 'source' | 'struck' | 'text' | 'type' | 'unit' | 'attempts' | 'correctAttempts' | 'incorrectAttempts', unknown>>

const unitFiles = import.meta.glob(['../data/*.json', '!../data/ejercicio_2A_b.json'], {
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
    (exercise.passage === undefined || isPassage(exercise.passage)) &&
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
      <del key={`${part}-${index}`} className="text-slate-400">
        {part}
      </del>
    ) : (
      part
    ),
  )
}

function loadUnits(): UnitData[] {
  return Object.entries(unitFiles)
    .map(([path, rawContent], index) => {
      const fileCode = path.split('/').pop()?.replace(/\.json$/, '') ?? ''
      const code = fileCode.toUpperCase() === 'FOTOCOPIAS' ? 'FOTOCOPIAS' : fileCode

      try {
        const parsed: unknown = JSON.parse(rawContent)

        if (!Array.isArray(parsed)) {
          return {
            code,
            exercises: [],
            error: 'Archivo mal formado',
            accent: unitTheme(code, index),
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
            accent: unitTheme(code, index),
          }
        }

        return {
          code,
          exercises: parsed as Exercise[],
          error: null,
          accent: unitTheme(code, index),
        }
      } catch {
        return {
          code,
          exercises: [],
          error: 'Archivo mal formado',
          accent: unitTheme(code, index),
        }
      }
    })
    .filter((unit) => unit.code.length > 0)
    .sort((a, b) => compareUnitCodes(a.code, b.code))
}

const units = loadUnits()

function exerciseProgressKey(unit: UnitData, exercise: Exercise) {
  return `${unit.code}:${exercise.id ?? exercise.question}`
}

function exerciseProgressKeys(unit: UnitData, exercise: Exercise): string[] {
  return exercise.type === 'gap' && exercise.passage
    ? exercise.passage.blanks.map((blank) => `${unit.code}:${blank.id}`)
    : [exerciseProgressKey(unit, exercise)]
}

function exerciseProgressState(unit: UnitData, exercise: Exercise, progress: Record<string, ExerciseProgress>) {
  const states = exerciseProgressKeys(unit, exercise).map((key) => progress[key])
  return {
    attempts: Math.min(...states.map((state) => state?.attempts ?? 0)),
    correctAttempts: Math.min(...states.map((state) => state?.correctAttempts ?? 0)),
    pendingReview: states.some((state) => state?.pendingReview),
  }
}

function recordAttempt(progress: Record<string, ExerciseProgress>, key: string, correct: boolean) {
  const previous = progress[key] ?? { attempts: 0, correctAttempts: 0, incorrectAttempts: 0, pendingReview: false }
  progress[key] = {
    attempts: previous.attempts + 1,
    correctAttempts: previous.correctAttempts + Number(correct),
    incorrectAttempts: previous.incorrectAttempts + Number(!correct),
    pendingReview: !correct,
  }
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
      !exercise.example && exerciseProgressState(unit, exercise, progress).pendingReview
        ? [{ unit, exercise, index }]
        : [],
    ),
  )
}

type UnitStats = {
  trackable: number
  completed: number
  attempted: number
  percentage: number
  continueIndex: number
}

function getUnitStats(unit: UnitData, progress: Record<string, ExerciseProgress>): UnitStats {
  const trackable = unit.exercises.filter((exercise) => !exercise.example).flatMap((exercise) => exerciseProgressKeys(unit, exercise))
  const stateOf = (exercise: Exercise) => exerciseProgressState(unit, exercise, progress)
  const completed = trackable.filter((key) => (progress[key]?.correctAttempts ?? 0) > 0).length
  const attempted = trackable.filter((key) => (progress[key]?.attempts ?? 0) > 0).length
  const firstUnanswered = unit.exercises.findIndex(
    (exercise) => !exercise.example && (stateOf(exercise)?.attempts ?? 0) === 0,
  )
  const firstTrackable = unit.exercises.findIndex((exercise) => !exercise.example)
  return {
    trackable: trackable.length,
    completed,
    attempted,
    percentage: trackable.length ? Math.round((completed / trackable.length) * 100) : 0,
    continueIndex: firstUnanswered >= 0 ? firstUnanswered : Math.max(0, firstTrackable),
  }
}

function levelFor(percentage: number) {
  if (percentage >= 90) return { label: 'Maestría C1', emoji: '👑' }
  if (percentage >= 60) return { label: 'Avanzado B2+', emoji: '🚀' }
  if (percentage >= 30) return { label: 'Explorador B2', emoji: '🧭' }
  if (percentage > 0) return { label: 'En marcha', emoji: '🌱' }
  return { label: 'Recién llegado', emoji: '👋' }
}

function ProgressBar({ value, color, className = 'h-3 bg-slate-100', label, testId }: { value: number; color: string; className?: string; label: string; testId?: string }) {
  return (
    <div role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={value} className={`lab-bar ${className}`} data-testid={testId}>
      <div className="lab-bar-fill" style={{ width: `${Math.max(value, value > 0 ? 4 : 0)}%`, background: color }} />
    </div>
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
  const [passageAnswers, setPassageAnswers] = useState<string[]>([])
  const [exerciseIndex, setExerciseIndex] = useState(0)
  const [submittedResult, setSubmittedResult] = useState<boolean | null>(null)
  const [savedProgress, setSavedProgress] = useState(loadProgress)
  const [isReviewMode, setIsReviewMode] = useState(false)
  const [reviewQueue, setReviewQueue] = useState<ReviewExercise[]>([])
  const [session, setSession] = useState<{ items: StudyItem[]; exam: boolean } | null>(null)
  const [hintLevel, setHintLevel] = useState(0)
  const [blockFilter, setBlockFilter] = useState<string>(ALL_BLOCKS)
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('all')
  const exerciseMainRef = useRef<HTMLElement>(null)
  const importFileInputRef = useRef<HTMLInputElement>(null)
  const enterActionRef = useRef<() => void>(() => {})
  const { progress, warning: storageWarning } = savedProgress
  const pendingReviewCount = getPendingReviewExercises(units, progress).length

  useEffect(() => {
    const handleEnter = (event: KeyboardEvent) => {
      if (
        event.key !== 'Enter'
        || event.repeat
        || event.isComposing
      ) return

      const target = event.target
      if (target instanceof Element && target.closest('button, summary')) return

      event.preventDefault()
      enterActionRef.current()
    }

    document.addEventListener('keydown', handleEnter)
    return () => document.removeEventListener('keydown', handleEnter)
  }, [])

  useEffect(() => {
    if (selectedUnit && !session) exerciseMainRef.current?.focus()
  }, [selectedUnit, session, exerciseIndex, isReviewMode])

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
    setBlockFilter(ALL_BLOCKS)
    setTypeFilter('all')
    setIsReviewMode(false)
    setReviewQueue([])
    setSelectedUnit(unit)
    setSelectedAnswer('')
    setPassageAnswers([])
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
    setPassageAnswers([])
    setSubmittedResult(null)
    setExerciseIndex(0)
  }

  const backToUnits = () => {
    setSession(null)
    setBlockFilter(ALL_BLOCKS)
    setTypeFilter('all')
    setHintLevel(0)
    setIsReviewMode(false)
    setReviewQueue([])
    setSelectedUnit(null)
    setSelectedAnswer('')
    setPassageAnswers([])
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
    const wasAttempted = (item: StudyItem) => item.exercise.passage
      ? item.exercise.passage.blanks.every((blank) => (progress[`${item.unitCode}:${blank.id}`]?.attempts ?? 0) > 0)
      : (progress[item.key]?.attempts ?? 0) > 0
    items.sort((a, b) => Number(wasAttempted(a)) - Number(wasAttempted(b)))
    setSession({ items: createStudyQueue(items), exam })
  }

  if (session) {
    enterActionRef.current = () => {}
    return <StudySession items={session.items} exam={session.exam} onExit={backToUnits} onRecord={(results) => {
      const nextProgress = { ...progress }
      for (const { item, correct, gapResults } of results) {
        if (item.exercise.passage && gapResults) {
          item.exercise.passage.blanks.forEach((blank, index) =>
            recordAttempt(nextProgress, `${item.unitCode}:${blank.id}`, gapResults[index] === true),
          )
        } else {
          recordAttempt(nextProgress, item.key, correct)
        }
      }
      saveProgress(nextProgress)
    }} />
  }

  if (!selectedUnit) {
    enterActionRef.current = () => {}
    const unitStats = units.map((unit) => ({ unit, stats: getUnitStats(unit, progress) }))
    const totalTrackable = unitStats.reduce((sum, { stats }) => sum + stats.trackable, 0)
    const totalCompleted = unitStats.reduce((sum, { stats }) => sum + stats.completed, 0)
    const totalAttempted = unitStats.reduce((sum, { stats }) => sum + stats.attempted, 0)
    const globalPercentage = totalTrackable ? Math.round((totalCompleted / totalTrackable) * 100) : 0
    const attemptsTotals = Object.values(progress).reduce(
      (acc, entry) => ({ attempts: acc.attempts + entry.attempts, correct: acc.correct + entry.correctAttempts }),
      { attempts: 0, correct: 0 },
    )
    const accuracy = attemptsTotals.attempts ? Math.round((attemptsTotals.correct / attemptsTotals.attempts) * 100) : 0
    const unitsMastered = unitStats.filter(({ stats }) => stats.trackable > 0 && stats.percentage === 100).length
    const level = levelFor(globalPercentage)

    return (
      <main className="lab-bg min-h-screen text-slate-900" data-testid="home-page">
        <header className="sticky top-0 z-50 border-b border-slate-200/80 bg-white/85 backdrop-blur-xl">
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-8">
            <button type="button" aria-label="Inicio de English Lab" data-testid="header-logo" className="flex items-center gap-3 text-left" onClick={backToUnits}>
              <span className="flex h-11 w-11 -rotate-6 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-400 to-sky-500 text-xl shadow-[0_4px_0_0_#0369a1] transition-transform duration-200 hover:rotate-0">
                🧪
              </span>
              <span>
                <span className="font-display block text-xl font-black leading-tight">English Lab</span>
                <span className="block text-xs font-bold text-slate-500">English File 5</span>
              </span>
            </button>
            <div className="flex items-center gap-3">
              <span className="hidden items-center gap-2 rounded-full bg-amber-100 px-3 py-1.5 text-xs font-extrabold text-amber-900 sm:inline-flex" data-testid="header-level-badge">
                {level.emoji} {level.label}
              </span>
              <span className="rounded-full bg-emerald-100 px-3 py-1.5 text-xs font-extrabold text-emerald-800" data-testid="header-global-percentage">
                {globalPercentage}% completado
              </span>
            </div>
          </div>
        </header>

        <div className="mx-auto max-w-6xl space-y-8 px-4 py-8 sm:px-8 sm:py-10">
          {storageWarning && (
            <p role="status" data-testid="storage-warning" className="rounded-2xl border-2 border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-800">
              {storageWarning}
            </p>
          )}

          <section className="grid gap-6 lg:grid-cols-[1.15fr_1fr]">
            <div className="anim-fade-up relative overflow-hidden rounded-[2rem] border-2 border-sky-100 bg-white p-6 shadow-[0_6px_0_0_#e0f2fe] sm:p-8">
              <span className="anim-float absolute -right-3 top-6 text-6xl opacity-90 [--r:12deg] sm:text-7xl" aria-hidden="true">📘</span>
              <span className="anim-float absolute bottom-4 right-24 hidden text-4xl [--r:-10deg] [animation-delay:1.2s] sm:block" aria-hidden="true">✏️</span>
              <p className="inline-flex rounded-full bg-sky-100 px-3 py-1 text-xs font-extrabold uppercase tracking-[0.08em] text-sky-800">
                Elige tu práctica
              </p>
              <h1 className="mt-4 max-w-md text-4xl font-black leading-[1.05] sm:text-5xl" data-testid="home-title">
                ¿Qué quieres practicar <span className="text-sky-500">hoy</span>?
              </h1>
              <p className="mt-3 max-w-md text-base font-medium text-slate-600">
                Ejercicios del Workbook por unidades. Responde, aprende de tus errores y sube de nivel.
              </p>
              <div className="mt-7 flex flex-wrap items-center gap-4">
                <button type="button" className="btn3d btn3d-green" data-testid="quick-session-button" onClick={() => startSession(units)}>
                  ⚡ Sesión rápida · 10 ejercicios
                </button>
                <button type="button" onClick={openErrorReview} disabled={pendingReviewCount === 0} className="btn3d btn3d-rose" data-testid="error-review-button">
                  🔁 Repaso de errores
                  <span className="rounded-full bg-white/25 px-2 py-0.5 text-xs" data-testid="error-review-count">{pendingReviewCount}</span>
                </button>
              </div>
              {pendingReviewCount === 0 && (
                <p role="status" className="mt-4 text-sm font-semibold text-slate-500" data-testid="no-errors-message">
                  ✨ No tienes errores pendientes
                </p>
              )}
            </div>

            <section
              aria-labelledby="global-progress-heading"
              data-testid="global-progress-card"
              className="anim-fade-up relative overflow-hidden rounded-[2rem] bg-gradient-to-br from-indigo-600 via-sky-600 to-emerald-500 p-6 text-white shadow-[0_6px_0_0_#3730a3] [animation-delay:80ms] sm:p-8"
            >
              <div className="pointer-events-none absolute -right-10 -top-10 h-40 w-40 rounded-full bg-white/10" />
              <div className="pointer-events-none absolute -bottom-14 left-10 h-32 w-32 rounded-full bg-white/10" />
              <div className="relative flex items-start justify-between gap-3">
                <div>
                  <h2 id="global-progress-heading" className="text-2xl font-black">Panel de progreso general</h2>
                  <p className="mt-1 text-sm font-medium text-white/80">Tu rendimiento acumulado en English File 5</p>
                </div>
                <span className="shrink-0 rounded-full bg-white/20 px-3 py-1 text-xs font-extrabold backdrop-blur" data-testid="global-level-badge">
                  {level.emoji} {level.label}
                </span>
              </div>
              <div className="relative mt-6 flex items-end gap-3">
                <span className="font-display text-6xl font-black leading-none" data-testid="global-percentage-value">{globalPercentage}%</span>
                <span className="pb-1 text-sm font-bold text-white/85">de ejercicios superados</span>
              </div>
              <ProgressBar value={globalPercentage} color="#fde047" className="relative mt-4 h-4 bg-white/25" label="Progreso global" testId="global-progress-bar" />
              <dl className="relative mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
                {[
                  { id: 'correct', label: 'Superados', value: `${totalCompleted}/${totalTrackable}` },
                  { id: 'attempted', label: 'Hechos', value: String(totalAttempted) },
                  { id: 'accuracy', label: 'Precisión', value: `${accuracy}%` },
                  { id: 'mastered', label: 'Unidades al 100%', value: `${unitsMastered}/${units.length}` },
                ].map((stat) => (
                  <div key={stat.id} className="rounded-2xl bg-white/15 p-3 backdrop-blur" data-testid={`global-stat-${stat.id}`}>
                    <dt className="text-[11px] font-extrabold uppercase tracking-[0.08em] text-white/75">{stat.label}</dt>
                    <dd className="font-display mt-1 text-xl font-black">{stat.value}</dd>
                  </div>
                ))}
              </dl>
              {pendingReviewCount > 0 && (
                <button type="button" onClick={openErrorReview} data-testid="global-review-button" className="relative mt-5 inline-flex items-center gap-2 rounded-2xl bg-white px-4 py-2.5 text-sm font-extrabold text-indigo-700 shadow-[0_4px_0_0_rgba(0,0,0,0.15)] transition-transform duration-150 hover:-translate-y-0.5 active:translate-y-0.5">
                  {pendingReviewCount} {pendingReviewCount === 1 ? 'error' : 'errores'} por repasar →
                </button>
              )}
            </section>
          </section>

          <section aria-labelledby="units-heading">
            <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
              <h2 id="units-heading" className="text-3xl font-black">Unidades</h2>
              <p className="text-sm font-semibold text-slate-500">{units.length} unidades · elige una para empezar</p>
            </div>
            <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
              {unitStats.map(({ unit, stats }, index) => {
                const theme = unit.accent
                return (
                  <article
                    key={unit.code}
                    data-testid={`unit-card-${unit.code}`}
                    className="anim-fade-up group relative flex flex-col overflow-hidden rounded-[1.75rem] border-2 bg-white p-5 transition-[transform,box-shadow] duration-200 hover:-translate-y-1"
                    style={{ borderColor: theme.border, boxShadow: `0 6px 0 0 ${theme.border}`, animationDelay: `${120 + index * 60}ms` }}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <span
                          className="font-display flex h-14 min-w-14 items-center justify-center rounded-2xl px-2 text-lg font-black text-white transition-transform duration-200 group-hover:-rotate-6"
                          style={{ background: theme.primary, boxShadow: `0 4px 0 0 ${theme.dark}` }}
                        >
                          {unit.code}
                        </span>
                        <div>
                          <p className="text-xs font-extrabold uppercase tracking-[0.08em]" style={{ color: theme.dark }}>
                            {unitLabel(unit.code)}
                          </p>
                          {unit.error ? (
                            <h3 className="mt-0.5 text-base font-extrabold text-rose-700">{unit.error}</h3>
                          ) : (
                            <h3 className="mt-0.5 text-lg font-extrabold" data-testid={`unit-exercise-count-${unit.code}`}>
                              {stats.trackable} {stats.trackable === 1 ? 'ejercicio' : 'ejercicios'}
                            </h3>
                          )}
                        </div>
                      </div>
                      <span className="text-3xl transition-transform duration-300 group-hover:scale-125" aria-hidden="true">
                        {stats.trackable > 0 && stats.percentage === 100 ? '⭐' : theme.emoji}
                      </span>
                    </div>
                    {!unit.error && (
                      <>
                        <div className="mt-5 rounded-2xl p-3" style={{ background: theme.light }}>
                          <div className="mb-2 flex justify-between text-xs font-extrabold" style={{ color: theme.text }}>
                            <span data-testid={`unit-percentage-${unit.code}`}>{stats.percentage}% acertados</span>
                            <span>{stats.attempted} de {stats.trackable} hechos</span>
                          </div>
                          <ProgressBar value={stats.percentage} color={theme.primary} className="h-3 bg-white" label={`Ejercicios acertados de la unidad ${unit.code}`} />
                        </div>
                        <div className="mt-4 flex gap-2">
                          <button
                            type="button"
                            data-testid={`unit-continue-button-${unit.code}`}
                            onClick={() => openUnit(unit, stats.continueIndex)}
                            className="btn3d flex-1 text-white"
                            style={{ background: theme.primary, borderColor: theme.dark, boxShadow: `0 4px 0 0 ${theme.dark}` }}
                          >
                            {stats.attempted > 0 ? 'Continuar' : 'Empezar'}
                            <ArrowIcon />
                          </button>
                          <button
                            type="button"
                            data-testid={`unit-reset-button-${unit.code}`}
                            onClick={() => resetUnit(unit)}
                            aria-label={`Reiniciar unidad ${unit.code}`}
                            title="Reiniciar unidad"
                            className="btn3d btn3d-white btn3d-sm"
                          >
                            ↺ Reiniciar
                          </button>
                        </div>
                        <div className="mt-3 grid grid-cols-2 gap-2">
                          <button type="button" className="btn3d btn3d-white btn3d-sm" data-testid={`unit-session-button-${unit.code}`} onClick={() => startSession([unit])}>⚡ Sesión de 10</button>
                          <button type="button" className="btn3d btn3d-white btn3d-sm" data-testid={`unit-exam-mode-button-${unit.code}`} onClick={() => startSession([unit], true)}>📝 Modo examen</button>
                        </div>
                      </>
                    )}
                  </article>
                )
              })}
            </div>
          </section>

          <section aria-labelledby="backup-heading" data-testid="backup-section" className="flex flex-col gap-4 rounded-[1.75rem] border-2 border-dashed border-slate-300 bg-white/70 p-5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 id="backup-heading" className="text-lg font-black">💾 Copia de seguridad</h2>
              <p className="text-sm font-medium text-slate-500">Tu progreso se guarda en este navegador. Exporta un archivo para no perderlo.</p>
            </div>
            <div className="flex flex-wrap gap-3">
              <button type="button" onClick={exportProgress} data-testid="backup-export-button" className="btn3d btn3d-sky btn3d-sm">Exportar progreso</button>
              <button type="button" onClick={() => importFileInputRef.current?.click()} data-testid="backup-import-button" className="btn3d btn3d-white btn3d-sm">Importar progreso</button>
              <input
                ref={importFileInputRef}
                type="file"
                accept=".json,application/json"
                className="hidden"
                data-testid="backup-import-input"
                onChange={(event) => {
                  const file = event.target.files?.[0]
                  event.target.value = ''
                  if (file) void importProgress(file)
                }}
              />
            </div>
          </section>
        </div>
      </main>
    )
  }

  const reviewExercise = isReviewMode ? reviewQueue[exerciseIndex] : null
  const activeUnit = reviewExercise?.unit ?? selectedUnit
  const openedUnit = selectedUnit
  const unitBlocks = listBlocks(openedUnit.exercises)
  const visibleExercises = filterExercises(openedUnit.exercises, blockFilter, typeFilter)
  const exercise = isReviewMode ? reviewExercise?.exercise : visibleExercises[exerciseIndex]
  const exerciseCount = isReviewMode ? reviewQueue.length : visibleExercises.length
  const trackableExerciseCount = visibleExercises.filter(
    (item) => !item.example,
  ).length
  const trackableExerciseIndex = visibleExercises
    .slice(0, exerciseIndex + 1)
    .filter((item) => !item.example).length
  const displayedExerciseIndex = isReviewMode ? exerciseIndex + 1 : trackableExerciseIndex
  const displayedExerciseCount = isReviewMode ? exerciseCount : trackableExerciseCount

  const submitAnswer = () => {
    if (!exercise || exercise.example || submittedResult !== null) return

    const gapResults = exercise.type === 'gap' && exercise.passage
      ? gradePassage(exercise.passage, passageAnswers)
      : null
    const correct = gapResults ? gapResults.every(Boolean) : selectedAnswer.trim() !== '' && (
      exercise.type === 'choice'
        ? selectedAnswer === exercise.answer
        : isGapAnswerCorrect(exercise, selectedAnswer))
    const nextProgress = { ...progress }
    exerciseProgressKeys(activeUnit, exercise).forEach((key, index) =>
      recordAttempt(nextProgress, key, gapResults ? gapResults[index] === true : correct),
    )
    saveProgress(nextProgress)
    setSubmittedResult(correct)
    exerciseMainRef.current?.focus()
  }

  const goToExercise = (index: number) => {
    setHintLevel(0)
    setExerciseIndex(index)
    setSelectedAnswer('')
    setPassageAnswers([])
    setSubmittedResult(null)
  }

  enterActionRef.current = () => {
    if (exercise?.example || submittedResult !== null) {
      if (exerciseIndex < exerciseCount - 1) goToExercise(exerciseIndex + 1)
      else backToUnits()
    } else {
      submitAnswer()
    }
  }

  // Changing a filter jumps to the first exercise of the selection not done yet.
  const applyFilters = (block: string, type: TypeFilter) => {
    const next = filterExercises(openedUnit.exercises, block, type)
    const firstUnanswered = next.findIndex(
      (item) =>
        !item.example && exerciseProgressState(openedUnit, item, progress).attempts === 0,
    )
    setBlockFilter(block)
    setTypeFilter(type)
    goToExercise(Math.max(0, firstUnanswered))
  }

  const theme = activeUnit.accent
  const chipClass = (active: boolean) =>
    `rounded-xl border-2 px-3 py-1.5 text-sm font-extrabold transition-[background-color,border-color,transform] duration-150 active:translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-40 ${
      active ? 'text-white' : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
    }`
  const chipStyle = (active: boolean) =>
    active ? { background: theme.primary, borderColor: theme.dark, boxShadow: `0 3px 0 0 ${theme.dark}` } : undefined
  const typeOptions: { value: TypeFilter; label: string }[] = [
    { value: 'all', label: 'Todos' },
    { value: 'choice', label: 'Elegir opción' },
    { value: 'gap', label: 'Escribir' },
  ]
  const exerciseProgressPercent = displayedExerciseCount
    ? Math.round(((submittedResult !== null ? displayedExerciseIndex : displayedExerciseIndex - 1) / displayedExerciseCount) * 100)
    : 0

  return (
    <main ref={exerciseMainRef} tabIndex={-1} data-testid="exercise-page" className="lab-bg min-h-screen text-slate-900 outline-none">
      <header className="sticky top-0 z-50 border-b border-slate-200/80 bg-white/85 backdrop-blur-xl">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-8">
          <button type="button" onClick={backToUnits} data-testid="exercise-back-button" className="btn3d btn3d-white btn3d-sm">
            <ArrowIcon direction="left" />
            {isReviewMode ? 'Salir del repaso' : 'Todas las unidades'}
          </button>
          <div className="flex items-center gap-3 text-right">
            <div>
              <span className="block text-sm font-extrabold" style={{ color: theme.dark }} data-testid="exercise-unit-label">
                {isReviewMode ? `Repaso de errores · ${unitLabel(activeUnit.code, '').trim()}` : unitLabel(activeUnit.code)}
              </span>
              {isReviewMode && (
                <span className="text-xs font-bold text-rose-600" data-testid="exercise-pending-count">
                  {pendingReviewCount} {pendingReviewCount === 1 ? 'error pendiente' : 'errores pendientes'}
                </span>
              )}
            </div>
            <span className="font-display flex h-10 min-w-10 items-center justify-center rounded-xl px-2 text-sm font-black text-white" style={{ background: theme.primary, boxShadow: `0 3px 0 0 ${theme.dark}` }}>
              {activeUnit.code}
            </span>
          </div>
        </div>
        {exercise && !exercise.example && (
          <div className="mx-auto max-w-6xl px-4 pb-3 sm:px-8">
            <ProgressBar value={exerciseProgressPercent} color={theme.primary} className="h-2.5 bg-slate-100" label="Avance en la unidad" testId="exercise-progress-bar" />
          </div>
        )}
      </header>

      <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6 sm:py-12">
        {storageWarning && (
          <p role="status" className="mb-5 rounded-2xl border-2 border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-800">
            {storageWarning}
          </p>
        )}

        {!isReviewMode && !selectedUnit.error && selectedUnit.exercises.length > 0 && (
          <section aria-label="Filtros de la unidad" data-testid="exercise-filters" className="mb-6 rounded-[1.5rem] border-2 border-slate-200 bg-white/80 p-5 backdrop-blur">
            {unitBlocks.length > 1 && (
              <div role="group" aria-label="Bloque" className="flex flex-wrap items-center gap-2">
                <span className="mr-1 text-xs font-extrabold uppercase tracking-[0.08em] text-slate-500">Bloque</span>
                {[ALL_BLOCKS, ...unitBlocks].map((block) => {
                  const count = filterExercises(selectedUnit.exercises, block, typeFilter).filter((item) => !item.example).length
                  return (
                    <button key={block} type="button" data-testid={`filter-block-${block === ALL_BLOCKS ? 'all' : block}`} aria-pressed={blockFilter === block} disabled={count === 0} onClick={() => applyFilters(block, typeFilter)} className={chipClass(blockFilter === block)} style={chipStyle(blockFilter === block)}>
                      {block === ALL_BLOCKS ? 'Todos' : block} · {count}
                    </button>
                  )
                })}
              </div>
            )}
            <div role="group" aria-label="Tipo" className={`flex flex-wrap items-center gap-2 ${unitBlocks.length > 1 ? 'mt-3' : ''}`}>
              <span className="mr-1 text-xs font-extrabold uppercase tracking-[0.08em] text-slate-500">Tipo</span>
              {typeOptions.map((option) => {
                const count = filterExercises(selectedUnit.exercises, blockFilter, option.value).filter((item) => !item.example).length
                return (
                  <button key={option.value} type="button" data-testid={`filter-type-${option.value}`} aria-pressed={typeFilter === option.value} disabled={count === 0} onClick={() => applyFilters(blockFilter, option.value)} className={chipClass(typeFilter === option.value)} style={chipStyle(typeFilter === option.value)}>
                    {option.label} · {count}
                  </button>
                )
              })}
            </div>
            {visibleExercises.length > 0 && (
              <details className="mt-4" data-testid="exercise-navigator">
                <summary className="cursor-pointer text-sm font-extrabold" style={{ color: theme.dark }}>Ir a un ejercicio</summary>
                <p className="mt-3 flex flex-wrap gap-3 text-xs font-semibold text-slate-500">
                  <span className="inline-flex items-center gap-1"><span className="h-3 w-3 rounded bg-emerald-400" /> Acertado</span>
                  <span className="inline-flex items-center gap-1"><span className="h-3 w-3 rounded bg-rose-400" /> Pendiente de repasar</span>
                  <span className="inline-flex items-center gap-1"><span className="h-3 w-3 rounded border-2 border-slate-300 bg-white" /> Sin hacer</span>
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {visibleExercises.map((item, index) => {
                    const state = exerciseProgressState(selectedUnit, item, progress)
                    const number = visibleExercises.slice(0, index + 1).filter((entry) => !entry.example).length
                    const tone = item.example
                      ? 'border-slate-200 bg-slate-50 text-slate-400'
                      : state?.pendingReview
                        ? 'border-rose-400 bg-rose-100 text-rose-800'
                        : (state?.correctAttempts ?? 0) > 0
                          ? 'border-emerald-400 bg-emerald-100 text-emerald-800'
                          : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                    return (
                      <button
                        key={exerciseProgressKey(selectedUnit, item) + index}
                        type="button"
                        data-testid={`navigator-item-${index}`}
                        aria-label={item.example ? `Ejemplo, ${exerciseBlock(item.source)}` : `Ir al ejercicio ${number}`}
                        aria-current={index === exerciseIndex ? 'true' : undefined}
                        onClick={() => goToExercise(index)}
                        className={`flex h-10 min-w-10 items-center justify-center rounded-xl border-2 px-2 text-sm font-extrabold transition-transform duration-150 hover:-translate-y-0.5 ${tone} ${index === exerciseIndex ? 'ring-4 ring-sky-300 ring-offset-2' : ''}`}
                      >
                        {item.example ? 'Ej' : number}
                      </button>
                    )
                  })}
                </div>
              </details>
            )}
            {(blockFilter !== ALL_BLOCKS || typeFilter !== 'all') && trackableExerciseCount > 0 && (
              <div className="mt-4 flex flex-wrap gap-3">
                <button type="button" className="btn3d btn3d-white btn3d-sm" data-testid="filtered-session-button" onClick={() => startSession([{ ...selectedUnit, exercises: visibleExercises }])}>⚡ Sesión de 10 con esta selección</button>
                <button type="button" className="btn3d btn3d-white btn3d-sm" data-testid="filtered-exam-button" onClick={() => startSession([{ ...selectedUnit, exercises: visibleExercises }], true)}>📝 Examen con esta selección</button>
              </div>
            )}
          </section>
        )}
        {!isReviewMode && selectedUnit.error ? (
          <div className="rounded-[2rem] border-2 border-rose-200 bg-white p-10 text-center">
            <p className="text-2xl font-black text-rose-700">Archivo mal formado</p>
            <p className="mt-2 font-medium text-slate-500">Revisa el archivo {selectedUnit.code}.json.</p>
          </div>
        ) : !exercise ? (
          <div className="rounded-[2rem] border-2 border-slate-200 bg-white p-10 text-center" data-testid="exercise-empty-state">
            <p className="text-4xl" aria-hidden="true">{isReviewMode ? '🎉' : '🔍'}</p>
            <p className="mt-3 text-2xl font-black">
              {isReviewMode ? 'No tienes errores pendientes' : selectedUnit.exercises.length > 0 ? 'No hay ejercicios con estos filtros' : 'Próximamente'}
            </p>
          </div>
        ) : (
          <div
            key={`${activeUnit.code}-${exerciseIndex}`}
            data-testid="exercise-card"
            className={`anim-fade-up rounded-[2rem] border-2 bg-white p-6 sm:p-9 ${submittedResult === false ? 'anim-shake' : ''}`}
            style={{ borderColor: theme.border, boxShadow: `0 6px 0 0 ${theme.border}, 0 24px 50px rgb(15 23 42 / 0.06)` }}
          >
            <div className="mb-6 flex flex-wrap items-center gap-3">
              {exercise.example ? (
                <span className="rounded-full bg-amber-100 px-3 py-1 text-sm font-extrabold text-amber-900" data-testid="exercise-example-badge">
                  📖 Ejemplo del libro
                </span>
              ) : (
                <span className="rounded-full px-3 py-1 text-sm font-extrabold" style={{ background: theme.light, color: theme.text }} data-testid="exercise-counter">
                  Pregunta {displayedExerciseIndex} de {displayedExerciseCount}
                </span>
              )}
              <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-bold text-slate-600">
                {exercise.type === 'choice' ? 'Elige una opción' : 'Escribe la respuesta'}
              </span>
            </div>
            {exercise.source && (
              <p className="mb-2 text-xs font-semibold text-slate-500">{exercise.source}</p>
            )}
            <h2 className="text-xl font-extrabold leading-relaxed sm:text-2xl" data-testid="exercise-question">
              {renderStruckText(exercise.question, exercise.struck)}
            </h2>

            {exercise.type === 'choice' ? (
              exercise.example ? (
                <div className="mt-7 rounded-2xl border-2 border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
                  <p className="font-extrabold">Respuesta correcta</p>
                  <p className="mt-1 font-semibold">{renderStruckText(exercise.answer, exercise.struck)}</p>
                  {exercise.explanation && <p className="mt-2">{exercise.explanation}</p>}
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
                    const letter = String.fromCharCode(65 + index)

                    return (
                      <button
                        key={option}
                        type="button"
                        data-testid={`exercise-option-${letter}`}
                        disabled={isStruck || submittedResult !== null}
                        onClick={() => {
                          setSelectedAnswer(option)
                          setSubmittedResult(null)
                          exerciseMainRef.current?.focus()
                        }}
                        className={`flex w-full items-center gap-4 rounded-2xl border-2 px-4 py-4 text-left text-base font-bold transition-[border-color,background-color,transform,box-shadow] duration-150 disabled:cursor-not-allowed sm:text-lg ${
                          isStruck
                            ? 'border-slate-200 bg-slate-50 text-slate-400'
                            : showCorrect
                              ? 'anim-pop border-emerald-500 bg-emerald-50 text-emerald-900 shadow-[0_3px_0_0_#059669]'
                              : showIncorrect
                                ? 'border-rose-500 bg-rose-50 text-rose-900 shadow-[0_3px_0_0_#e11d48]'
                                : isSelected
                                  ? 'border-sky-500 bg-sky-50 text-sky-900 shadow-[0_3px_0_0_#0284c7]'
                                  : 'border-slate-200 bg-white text-slate-800 shadow-[0_3px_0_0_#e2e8f0] hover:border-sky-300 hover:bg-sky-50/50 active:translate-y-0.5'
                        }`}
                      >
                        <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border-2 text-sm font-black ${
                          showCorrect ? 'border-emerald-500 bg-emerald-500 text-white' : showIncorrect ? 'border-rose-500 bg-rose-500 text-white' : isSelected ? 'border-sky-500 bg-sky-500 text-white' : 'border-slate-200 text-slate-500'
                        }`}>
                          {showCorrect ? '✓' : showIncorrect ? '✗' : letter}
                        </span>
                        <span>{renderStruckText(option, exercise.struck)}</span>
                      </button>
                    )
                  })}
                </div>
              )
            ) : exercise.passage ? (
              <PassageExercise passage={exercise.passage} answers={passageAnswers} onChange={setPassageAnswers} results={submittedResult === null ? null : gradePassage(exercise.passage, passageAnswers)} />
            ) : (
              <div className="mt-7">
                <p className="mb-4 text-lg font-semibold text-slate-600" data-testid="exercise-gap-text">
                  {renderStruckText(exercise.text, exercise.struck)}
                </p>
                {exercise.example ? (
                  <div className="rounded-2xl border-2 border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
                    <p className="font-extrabold">Respuesta correcta</p>
                    <p className="mt-1 font-semibold">{exercise.answer}</p>
                    {exercise.explanation && <p className="mt-2">{exercise.explanation}</p>}
                  </div>
                ) : (
                  <input
                    aria-label="Tu respuesta"
                    data-testid="exercise-gap-input"
                    readOnly={submittedResult !== null}
                    value={selectedAnswer}
                    onChange={(event) => {
                      setSelectedAnswer(event.target.value)
                      setSubmittedResult(null)
                    }}
                    placeholder="Escribe tu respuesta"
                    className={`w-full rounded-2xl border-2 bg-white px-4 py-4 text-lg font-bold outline-none transition-[border-color,box-shadow] duration-150 focus:border-sky-500 focus:ring-4 focus:ring-sky-100 ${
                      submittedResult === true ? 'border-emerald-500 bg-emerald-50' : submittedResult === false ? 'border-rose-500 bg-rose-50' : 'border-slate-300'
                    }`}
                  />
                )}
              </div>
            )}

            {exercise.struck && exercise.struck.length > 0 && (
              <p className="mt-4 text-xs font-semibold text-slate-500">
                Las palabras tachadas ya se usan en los ejemplos del libro
              </p>
            )}

            {exercise.type === 'gap' && !exercise.passage && !exercise.example && submittedResult === null && (
              <div className="mt-5 flex flex-wrap items-center gap-3">
                <button type="button" className="btn3d btn3d-white btn3d-sm" data-testid="exercise-hint-button" disabled={hintLevel >= 2} onClick={() => setHintLevel(hintLevel + 1)}>💡 {hintLevel ? 'Mostrar longitud' : 'Mostrar pista'}</button>
                {hintLevel > 0 && <p role="status" className="rounded-xl bg-amber-50 px-3 py-2 text-sm font-bold text-amber-900" data-testid="exercise-hint-text">Pista: {getStudyHint(exercise.answer, hintLevel)}</p>}
              </div>
            )}

            {!exercise.example && submittedResult !== null && (
              <div
                role="status"
                data-testid="exercise-feedback-box"
                className={`anim-pop mt-6 flex gap-3 rounded-2xl border-2 px-4 py-4 text-sm ${
                  submittedResult ? 'border-emerald-300 bg-emerald-50 text-emerald-900' : 'border-rose-300 bg-rose-50 text-rose-900'
                }`}
              >
                <span className="text-2xl" aria-hidden="true">{submittedResult ? '🎉' : '🤔'}</span>
                <div>
                  <p className="text-base font-black">{submittedResult ? '¡Correcto, muy bien!' : 'Casi. Inténtalo de nuevo más tarde.'}</p>
                  {!submittedResult && !(exercise.type === 'gap' && exercise.passage) && (
                    <p className="mt-1 font-bold">Respuesta correcta: {exercise.answer}</p>
                  )}
                  {exercise.explanation && (
                    <p className="mt-2 font-medium">{exercise.explanation}</p>
                  )}
                </div>
              </div>
            )}

            <div className="mt-7 flex flex-wrap items-center justify-between gap-3">
              {!exercise.example && (
                <button
                  type="button"
                  data-testid="exercise-check-button"
                  onClick={submitAnswer}
                  disabled={submittedResult !== null}
                  className="btn3d btn3d-green"
                >
                  Comprobar respuesta
                </button>
              )}
              <div className="flex gap-2">
                {!exercise.example && !isReviewMode && (
                  <button
                    type="button"
                    data-testid="exercise-prev-button"
                    onClick={() => goToExercise(Math.max(0, exerciseIndex - 1))}
                    disabled={exerciseIndex === 0}
                    className="btn3d btn3d-white"
                  >
                    Anterior
                  </button>
                )}
                {exerciseIndex < exerciseCount - 1 ? (
                  <button
                    type="button"
                    data-testid="exercise-next-button"
                    onClick={() => goToExercise(exerciseIndex + 1)}
                    className={`btn3d ${submittedResult !== null || exercise.example ? 'btn3d-sky' : 'btn3d-white'}`}
                  >
                    Siguiente
                    <ArrowIcon />
                  </button>
                ) : exercise.example ? (
                  <button type="button" data-testid="exercise-next-button" onClick={backToUnits} className="btn3d btn3d-sky">
                    Siguiente
                    <ArrowIcon />
                  </button>
                ) : (
                  <button type="button" data-testid="exercise-finish-button" onClick={backToUnits} className="btn3d btn3d-white">
                    {isReviewMode ? 'Terminar repaso' : 'Unidades'}
                  </button>
                )}
              </div>
            </div>
            <p className="mt-4 text-xs font-semibold text-slate-400">⌨️ Pulsa Enter para comprobar y otra vez para avanzar.</p>
          </div>
        )}
      </div>
    </main>
  )
}
