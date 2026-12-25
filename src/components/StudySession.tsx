import { useEffect, useRef, useState } from 'react'
import { checkStudyAnswer, getStudyHint, getStudyScore, type StudyItem } from '@/lib/studySession'
import { unitLabel } from '@/lib/unitNames'
import Confetti from './Confetti'
import PassageExercise from './PassageExercise'
import { gradePassage } from '@/lib/passage'

type Props = {
  items: StudyItem[]
  exam: boolean
  onExit: () => void
  onRecord: (results: { item: StudyItem; correct: boolean; gapResults?: boolean[] }[]) => void
}

export default function StudySession({ items, exam, onExit, onRecord }: Props) {
  const [queue, setQueue] = useState(items)
  const [index, setIndex] = useState(0)
  const [answer, setAnswer] = useState('')
  const [answers, setAnswers] = useState<string[]>([])
  const [passageAnswer, setPassageAnswer] = useState<string[]>([])
  const [passageAnswers, setPassageAnswers] = useState<string[][]>([])
  const [result, setResult] = useState<boolean | null>(null)
  const [hint, setHint] = useState(0)
  const [finished, setFinished] = useState(false)
  const [started, setStarted] = useState(() => Date.now())
  const [seconds, setSeconds] = useState(0)
  const mainRef = useRef<HTMLElement>(null)
  const item = queue[index]
  const results = queue.map((entry, i) => entry.exercise.passage
    ? gradePassage(entry.exercise.passage, passageAnswers[i] ?? []).every(Boolean)
    : checkStudyAnswer(entry.exercise, answers[i] ?? ''))
  const missed = queue.filter((_, i) => !results[i])

  const advance = (nextAnswers: string[], nextPassageAnswers: string[][]) => {
    if (index === queue.length - 1) {
      if (exam) onRecord(queue.map((entry, i) => {
        const gapResults = entry.exercise.passage && gradePassage(entry.exercise.passage, nextPassageAnswers[i] ?? [])
        return gapResults
          ? { item: entry, correct: gapResults.every(Boolean), gapResults }
          : { item: entry, correct: checkStudyAnswer(entry.exercise, nextAnswers[i] ?? '') }
      }))
      setSeconds(Math.round((Date.now() - started) / 1000))
      setFinished(true)
    } else {
      setIndex(index + 1)
      setAnswer('')
      setPassageAnswer([])
      setResult(null)
      setHint(0)
    }
  }

  const submit = () => {
    if (!item || result !== null) return
    const nextAnswers = [...answers, answer]
    const nextPassageAnswers = [...passageAnswers, passageAnswer]
    setAnswers(nextAnswers)
    setPassageAnswers(nextPassageAnswers)
    if (exam) advance(nextAnswers, nextPassageAnswers)
    else {
      const gapResults = item.exercise.passage && gradePassage(item.exercise.passage, passageAnswer)
      const correct = gapResults ? gapResults.every(Boolean) : checkStudyAnswer(item.exercise, answer)
      setResult(correct)
      mainRef.current?.focus()
      onRecord([gapResults ? { item, correct, gapResults } : { item, correct }])
    }
  }

  useEffect(() => {
    mainRef.current?.focus()
  }, [finished, index])

  useEffect(() => {
    const handleEnter = (event: KeyboardEvent) => {
      if (
        event.key !== 'Enter'
        || event.repeat
        || event.isComposing
        || finished
      ) return

      const target = event.target
      if (target instanceof Element && target.closest('button, summary')) return

      event.preventDefault()
      if (result !== null) advance(answers, passageAnswers)
      else submit()
    }

    document.addEventListener('keydown', handleEnter)
    return () => document.removeEventListener('keydown', handleEnter)
  }, [finished, index, result, answer, answers, passageAnswer, passageAnswers, exam, queue])

  const retry = () => {
    setQueue(missed)
    setIndex(0)
    setAnswers([])
    setAnswer('')
    setPassageAnswer([])
    setPassageAnswers([])
    setResult(null)
    setHint(0)
    setFinished(false)
    setStarted(Date.now())
  }

  const score = getStudyScore(results)

  return (
    <main ref={mainRef} tabIndex={-1} className="study-page lab-bg outline-none" data-testid="study-session">
      <header className="study-header">
        <button className="study-button secondary" onClick={onExit} data-testid="session-exit-button">← Volver a unidades</button>
        <span className={`study-mode-badge ${exam ? 'exam' : ''}`} data-testid="session-mode-badge">{exam ? '📝 Modo examen' : '⚡ Sesión rápida'}</span>
      </header>
      {finished ? (
        <section className="study-card" aria-labelledby="session-summary" data-testid="session-summary">
          {score === 100 && <Confetti />}
          <p className="study-eyebrow">{exam ? 'Examen entregado' : '¡Sesión completada!'}</p>
          <div className="flex items-center gap-4">
            <span className="text-5xl anim-pop" aria-hidden="true">{score === 100 ? '🏆' : score >= 70 ? '🎉' : score >= 40 ? '💪' : '📚'}</span>
            <h1 id="session-summary">Resumen de {exam ? 'examen' : 'sesión'}</h1>
          </div>
          <div className="study-stats">
            <div data-testid="summary-score"><strong>{score}%</strong><span>Aciertos</span></div>
            <div data-testid="summary-correct"><strong>{results.filter(Boolean).length}/{queue.length}</strong><span>Respuestas correctas</span></div>
            <div data-testid="summary-time"><strong>{Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')}</strong><span>Tiempo</span></div>
          </div>
          <h2>{missed.length ? `${missed.length} ejercicios para repasar` : '¡Todo correcto! Buen trabajo.'}</h2>
          {queue.map((entry, i) => <article className="study-result" key={entry.key} data-testid={`summary-result-${i}`}>
            <p><strong className={results[i] ? 'ok' : 'ko'}>{results[i] ? '✓' : '✗'} {unitLabel(entry.unitCode)}</strong> · {entry.exercise.question}</p>
            {entry.exercise.passage ? (
              <PassageExercise passage={entry.exercise.passage} answers={passageAnswers[i] ?? []} onChange={() => {}} results={gradePassage(entry.exercise.passage, passageAnswers[i] ?? [])} />
            ) : (
              <>
                <p>Tu respuesta: {answers[i]}</p>
                {!results[i] && <p>Respuesta correcta: <strong>{entry.exercise.answer}</strong></p>}
              </>
            )}
            {entry.exercise.explanation && <p className="text-slate-500">{entry.exercise.explanation}</p>}
          </article>)}
          <div className="study-actions">
            {missed.length > 0 && <button className="study-button" onClick={retry} data-testid="summary-retry-button">Repasar fallos de esta tanda</button>}
            <button className="study-button secondary" onClick={onExit} data-testid="summary-exit-button">Volver a unidades</button>
          </div>
        </section>
      ) : item ? (
        <section className="study-card" aria-labelledby="study-question" data-testid="session-question-card">
          <p className="study-eyebrow" data-testid="session-question-counter">{unitLabel(item.unitCode)} · Pregunta {index + 1} de {queue.length}</p>
          <div className="lab-bar study-progress" role="progressbar" aria-label="Avance de la sesión" aria-valuemin={0} aria-valuemax={queue.length} aria-valuenow={index}>
            <div className="lab-bar-fill" style={{ width: `${Math.max(4, (index / queue.length) * 100)}%` }} />
          </div>
          {exam && <p className="study-note">Responde sin pistas. Verás tu nota y las soluciones al entregar.</p>}
          {item.exercise.source && <p className="study-note">{item.exercise.source}</p>}
          <h1 id="study-question">{item.exercise.question}</h1>
          {item.exercise.passage ? (
            <PassageExercise passage={item.exercise.passage} answers={passageAnswer} onChange={setPassageAnswer} results={result === null ? null : gradePassage(item.exercise.passage, passageAnswer)} />
          ) : item.exercise.type === 'choice' ? (
            <div className="study-options">{item.exercise.options?.map((option, i) => {
              const struck = item.exercise.struck?.some((term) => term && option.toLowerCase().includes(term.toLowerCase()))
              return <button key={option} data-testid={`session-option-${String.fromCharCode(65 + i)}`} className={`study-option ${answer === option ? 'selected' : ''}`} disabled={Boolean(struck) || result !== null} aria-pressed={answer === option} onClick={() => {
                setAnswer(option)
                mainRef.current?.focus()
              }}>{struck ? <del>{option}</del> : option}</button>
            })}</div>
          ) : (
            <div className="study-options">
              <p className="text-lg font-semibold text-slate-600">{item.exercise.text}</p>
              <input data-testid="session-gap-input" aria-label="Tu respuesta" placeholder="Escribe tu respuesta" value={answer} readOnly={result !== null} onChange={(event) => setAnswer(event.target.value)} />
              {!exam && result === null && <button data-testid="session-hint-button" className="study-button secondary justify-self-start" disabled={hint >= 2} onClick={() => setHint(hint + 1)}>{hint ? 'Mostrar longitud' : 'Mostrar pista'}</button>}
              {hint > 0 && <p role="status" className="study-note" data-testid="session-hint-text">💡 Pista: {getStudyHint(item.exercise.answer, hint)}</p>}
            </div>
          )}
          {!exam && result !== null && <div role="status" data-testid="session-feedback" className={`study-feedback ${result ? '' : 'wrong'}`}>
            <strong>{result ? '¡Correcto!' : 'Esta vez no. Repasaremos este ejercicio al final.'}</strong>
            {!result && !item.exercise.passage && <p>Respuesta correcta: {item.exercise.answer}</p>}
            {item.exercise.explanation && <p>{item.exercise.explanation}</p>}
          </div>}
          <div className="study-actions">
            {result === null ? <button className="study-button" data-testid="session-submit-button" onClick={submit}>{exam ? index === queue.length - 1 ? 'Entregar examen' : 'Guardar y siguiente' : 'Comprobar respuesta'}</button>
              : <button className="study-button" data-testid="session-next-button" onClick={() => advance(answers, passageAnswers)}>{index === queue.length - 1 ? 'Ver resumen' : 'Siguiente'}</button>}
            <span className="study-note">Enter para {result === null ? 'responder' : 'avanzar'}</span>
          </div>
        </section>
      ) : <section className="study-card"><h1>No hay ejercicios disponibles</h1></section>}
    </main>
  )
}
