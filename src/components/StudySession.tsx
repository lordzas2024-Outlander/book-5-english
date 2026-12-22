import { useRef, useState } from 'react'
import { checkStudyAnswer, getStudyHint, getStudyScore, type StudyItem } from '@/lib/studySession'
import { unitLabel } from '@/lib/unitNames'

type Props = {
  items: StudyItem[]
  exam: boolean
  onExit: () => void
  onRecord: (results: { item: StudyItem; correct: boolean }[]) => void
}

export default function StudySession({ items, exam, onExit, onRecord }: Props) {
  const [queue, setQueue] = useState(items)
  const [index, setIndex] = useState(0)
  const [answer, setAnswer] = useState('')
  const [answers, setAnswers] = useState<string[]>([])
  const [result, setResult] = useState<boolean | null>(null)
  const [hint, setHint] = useState(0)
  const [finished, setFinished] = useState(false)
  const [started, setStarted] = useState(() => Date.now())
  const [seconds, setSeconds] = useState(0)
  const mainRef = useRef<HTMLElement>(null)
  const item = queue[index]
  const results = queue.map((entry, i) => checkStudyAnswer(entry.exercise, answers[i] ?? ''))
  const missed = queue.filter((_, i) => !results[i])

  const advance = (nextAnswers: string[]) => {
    if (index === queue.length - 1) {
      if (exam) onRecord(queue.map((entry, i) => ({ item: entry, correct: checkStudyAnswer(entry.exercise, nextAnswers[i] ?? '') })))
      setSeconds(Math.round((Date.now() - started) / 1000))
      setFinished(true)
    } else {
      setIndex(index + 1)
      setAnswer('')
      setResult(null)
      setHint(0)
    }
  }

  const submit = () => {
    if (!item || result !== null) return
    const nextAnswers = [...answers, answer]
    setAnswers(nextAnswers)
    if (exam) advance(nextAnswers)
    else {
      const correct = checkStudyAnswer(item.exercise, answer)
      setResult(correct)
      mainRef.current?.focus()
      onRecord([{ item, correct }])
    }
  }

  const retry = () => {
    setQueue(missed)
    setIndex(0)
    setAnswers([])
    setAnswer('')
    setResult(null)
    setHint(0)
    setFinished(false)
    setStarted(Date.now())
  }

  return (
    <main ref={mainRef} tabIndex={-1} className="study-page" onKeyDown={(event) => {
      if (event.key !== 'Enter' || event.repeat || event.nativeEvent.isComposing || finished) return
      if ((event.target as HTMLElement).tagName === 'BUTTON') return
      event.preventDefault()
      if (result !== null) advance(answers)
      else submit()
    }}>
      <header className="study-header">
        <button className="study-button secondary" onClick={onExit}>Volver a unidades</button>
        <span>{exam ? 'Modo examen' : 'Sesión rápida'}</span>
      </header>
      {finished ? (
        <section className="study-card" aria-labelledby="session-summary">
          <p className="study-eyebrow">{exam ? 'Examen entregado' : '¡Sesión completada!'}</p>
          <h1 id="session-summary">Resumen de {exam ? 'examen' : 'sesión'}</h1>
          <div className="study-stats">
            <div><strong>{getStudyScore(results)}%</strong><span>Aciertos</span></div>
            <div><strong>{results.filter(Boolean).length}/{queue.length}</strong><span>Respuestas correctas</span></div>
            <div><strong>{Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')}</strong><span>Tiempo</span></div>
          </div>
          <h2>{missed.length ? `${missed.length} ejercicios para repasar` : '¡Todo correcto! Buen trabajo.'}</h2>
          {queue.map((entry, i) => <article className="study-result" key={entry.key}>
            <p><strong>{results[i] ? '✓' : '✗'} {unitLabel(entry.unitCode, 'Unidad')}</strong> · {entry.exercise.question}</p>
            <p>Tu respuesta: {answers[i]}</p>
            {!results[i] && <p>Respuesta correcta: <strong>{entry.exercise.answer}</strong></p>}
            {entry.exercise.explanation && <p>{entry.exercise.explanation}</p>}
          </article>)}
          <div className="study-actions">
            {missed.length > 0 && <button className="study-button" onClick={retry}>Repasar fallos de esta tanda</button>}
            <button className="study-button secondary" onClick={onExit}>Volver a unidades</button>
          </div>
        </section>
      ) : item ? (
        <section className="study-card" aria-labelledby="study-question">
          <p className="study-eyebrow">{unitLabel(item.unitCode, 'Unidad')} · Pregunta {index + 1} de {queue.length}</p>
          <progress aria-label="Avance de la sesión" value={index} max={queue.length} />
          {exam && <p className="study-note">Responde sin pistas. Verás tu nota y las soluciones al entregar.</p>}
          {item.exercise.source && <p className="study-note">{item.exercise.source}</p>}
          <h1 id="study-question">{item.exercise.question}</h1>
          {item.exercise.type === 'choice' ? (
            <div className="study-options">{item.exercise.options?.map((option) => {
              const struck = item.exercise.struck?.some((term) => term && option.toLowerCase().includes(term.toLowerCase()))
              return <button key={option} className={`study-option ${answer === option ? 'selected' : ''}`} disabled={Boolean(struck) || result !== null} aria-pressed={answer === option} onClick={() => setAnswer(option)}>{struck ? <del>{option}</del> : option}</button>
            })}</div>
          ) : (
            <div className="study-options">
              <p>{item.exercise.text}</p>
              <input aria-label="Tu respuesta" placeholder="Escribe tu respuesta" value={answer} readOnly={result !== null} onChange={(event) => setAnswer(event.target.value)} />
              {!exam && result === null && <button className="study-button secondary" disabled={hint >= 2} onClick={() => setHint(hint + 1)}>{hint ? 'Mostrar longitud' : 'Mostrar pista'}</button>}
              {hint > 0 && <p role="status" className="study-note">Pista: {getStudyHint(item.exercise.answer, hint)}</p>}
            </div>
          )}
          {!exam && result !== null && <div role="status" className="study-feedback">
            <strong>{result ? '¡Correcto!' : 'Esta vez no. Repasaremos este ejercicio al final.'}</strong>
            {!result && <p>Respuesta correcta: {item.exercise.answer}</p>}
            {item.exercise.explanation && <p>{item.exercise.explanation}</p>}
          </div>}
          <div className="study-actions">
            {result === null ? <button className="study-button" onClick={submit}>{exam ? index === queue.length - 1 ? 'Entregar examen' : 'Guardar y siguiente' : 'Comprobar respuesta'}</button>
              : <button className="study-button" onClick={() => advance(answers)}>{index === queue.length - 1 ? 'Ver resumen' : 'Siguiente'}</button>}
            <span className="study-note">Enter para {result === null ? 'responder' : 'avanzar'}</span>
          </div>
        </section>
      ) : <section className="study-card"><h1>No hay ejercicios disponibles</h1></section>}
    </main>
  )
}