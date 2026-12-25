import { Fragment } from 'react'
import type { Passage } from '@/lib/passage'

type Props = {
  passage: Passage
  answers: string[]
  onChange: (answers: string[]) => void
  results: boolean[] | null
}

export default function PassageExercise({ passage, answers, onChange, results }: Props) {
  return (
    <div className="mt-7 space-y-4 text-lg font-semibold leading-relaxed text-slate-600">
      <h3 className="font-extrabold text-slate-900">{passage.title}</h3>
      {passage.paragraphs.map((paragraph, paragraphIndex) => (
        <p key={paragraphIndex}>
          {paragraph.split(/(\{\d+\})/g).map((part, partIndex) => {
            const marker = /^\{(\d+)\}$/.exec(part)
            if (!marker) return <Fragment key={partIndex}>{part}</Fragment>
            const index = Number(marker[1]) - 1
            return (
              <span key={partIndex}>
                <input
                  aria-label={`Hueco ${index + 1}`}
                  aria-invalid={results === null ? undefined : !results[index]}
                  data-testid={`passage-input-${index + 1}`}
                  value={answers[index] ?? ''}
                  readOnly={results !== null}
                  onChange={(event) => {
                    const next = [...answers]
                    next[index] = event.target.value
                    onChange(next)
                  }}
                  className={`mx-1 inline-block w-36 max-w-full rounded-xl border-2 px-2 py-1 text-base outline-none focus:border-sky-500 focus:ring-4 focus:ring-sky-100 ${results === null ? 'border-slate-300 bg-white' : results[index] ? 'border-emerald-500 bg-emerald-50' : 'border-rose-500 bg-rose-50'}`}
                />
                {results && <span className="sr-only">{results[index] ? 'Correcto' : 'Incorrecto'}</span>}
                {results && !results[index] && (
                  <span className="text-sm text-rose-700"> ({passage.blanks[index]?.answers.join(' / ')})</span>
                )}
              </span>
            )
          })}
        </p>
      ))}
    </div>
  )
}
