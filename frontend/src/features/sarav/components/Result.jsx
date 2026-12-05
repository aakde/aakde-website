import { Link } from 'react-router-dom'
import { DASH } from '../../../components/ui'

const fmtTime = (s) => `${Math.floor(s / 60)}m ${String(s % 60).padStart(2, '0')}s`

function getOptionText(opt) {
  return typeof opt === 'string' ? opt : opt?.text ?? ''
}

function getOptionId(opt, index) {
  return typeof opt === 'string' ? index : opt?.id ?? index
}

export default function Result({ test, result, responses, timeTaken, onRetake }) {
  const correct = result.correctCount ?? result.correct ?? 0
  const wrong = result.wrongCount ?? result.wrong ?? 0
  const skipped = result.skippedCount ?? result.skipped ?? 0
  const attempted = correct + wrong
  const accuracy =
    result.accuracy ?? (attempted > 0 ? Math.round((correct / attempted) * 100) : 0)

  const stats = [
    ['Correct', correct],
    ['Wrong', wrong],
    ['Not attempted', skipped],
    ['Accuracy', `${accuracy}%`],
    ['Time taken', fmtTime(timeTaken ?? 0)],
  ]

  const topics = Object.entries(result.byTopic ?? {})

  return (
    <div className="mx-auto max-w-3xl space-y-12">
      <div>
        <p className="mb-3 text-xs font-semibold uppercase tracking-[0.2em] text-soft">{test.title}</p>
        <h1 className="text-3xl font-semibold tracking-tight md:text-4xl">Your result</h1>
        <p className="mt-6 font-display text-6xl font-bold tracking-tight text-accent">
          {result.score} <span className="text-2xl font-semibold text-soft">/ {result.maxScore}</span>
        </p>
      </div>

      <dl className={`grid grid-cols-2 border-y ${DASH} sm:grid-cols-5`}>
        {stats.map(([label, value]) => (
          <div key={label} className="p-4">
            <dt className="text-xs uppercase tracking-[0.12em] text-soft">{label}</dt>
            <dd className="mt-1 font-display text-lg font-semibold">{value}</dd>
          </div>
        ))}
      </dl>

      {topics.length > 0 && (
        <section>
          <h2 className="mb-5 text-xl font-semibold">Topic-wise analysis</h2>
          <ul className="space-y-4">
            {topics.map(([topic, t]) => {
              const pct = t.total > 0 ? (t.correct / t.total) * 100 : 0
              return (
                <li key={topic}>
                  <div className="mb-1.5 flex justify-between text-sm">
                    <span className="font-medium">{topic}</span>
                    <span className="text-soft">{t.correct} / {t.total} correct</span>
                  </div>
                  <div className="h-2 bg-haze"><div className="h-full bg-bright" style={{ width: `${pct}%` }} /></div>
                </li>
              )
            })}
          </ul>
        </section>
      )}

      <section>
        <h2 className="mb-5 text-xl font-semibold">Attempt summary</h2>
        <ol className="space-y-5">
          {(test.questions ?? []).map((q, i) => {
            const given = responses?.[q.id]?.answer
            const hasAnswer = given !== undefined && given !== null && given !== ''
            const hasKey = typeof q.answer === 'number'

            return (
              <li key={q.id} className={`border ${DASH} p-6`}>
                <p className="mb-2 text-xs font-semibold uppercase tracking-[0.15em] text-soft">
                  Question {i + 1}{q.topic ? ` · ${q.topic}` : ''}
                </p>
                <p className="font-semibold">{q.text}</p>
                <ul className="mt-4 grid gap-2 text-sm">
                  {(q.options ?? []).map((opt, j) => {
                    const optId = getOptionId(opt, j)
                    const isCorrect = hasKey && j === q.answer
                    const isPicked = given === optId || given === j
                    const isWrongPick = hasKey && isPicked && !isCorrect

                    return (
                      <li
                        key={optId}
                        className={`px-3 py-2 ${
                          isCorrect
                            ? 'border border-success font-semibold text-success'
                            : isWrongPick
                              ? 'border border-danger font-semibold text-danger'
                              : isPicked
                                ? 'border border-main/40 font-medium'
                                : `border ${DASH}`
                        }`}
                      >
                        {String.fromCharCode(65 + j)}. {getOptionText(opt)}
                        {isCorrect && ' (correct answer)'}
                        {isWrongPick && ' (your answer)'}
                        {!hasKey && isPicked && ' (selected)'}
                      </li>
                    )
                  })}
                </ul>
                {!hasAnswer && <p className="mt-3 text-sm text-soft">You did not attempt this question.</p>}
                {q.explanation && (
                  <p className="mt-4 text-sm text-soft">
                    <span className="font-semibold text-main">Explanation: </span>
                    {q.explanation}
                  </p>
                )}
              </li>
            )
          })}
        </ol>
      </section>

      <div className="flex flex-wrap gap-3">
        <button type="button" onClick={onRetake} className="btn btn-primary">Retake test</button>
        <Link to="/services/sarav" className="btn border border-main/30 text-main hover:bg-main/10">Back to SARAV</Link>
      </div>
    </div>
  )
}