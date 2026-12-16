import { DASH } from '../../../components/ui'
import { exams } from '../data/exams'
import { Legend } from './status'

function fmt(n) {
  const abs = Math.abs(Number(n) || 0)
  const thirds = Math.round(abs * 3)
  if (Math.abs(abs * 3 - thirds) < 1e-6 && thirds % 3 !== 0) return `${thirds}/3`
  return String(Math.round(abs * 100) / 100)
}

function parseQuestionCountFromInstructions(instructions = '') {
  const match = String(instructions).match(/(\d+)\s+questions?\b/i)
  return match ? Number(match[1]) : 0
}

function formatMarkSummary(summary, questions, test) {
  if (summary?.marksList?.length) {
    const positiveText = summary.marksList.map((m) => `+${fmt(m)}`).join(' / ')
    const nonZeroNegs = summary.negativeMarksList.filter((neg) => Number(neg) > 0)
    const negativeText =
      nonZeroNegs.length > 0
        ? nonZeroNegs.map((neg) => `−${fmt(neg)}`).join(' / ')
        : 'No penalty'
    return { positiveText, negativeText }
  }

  const firstQ = questions[0]
  const bpMarks = test.blueprint?.marks ?? test.blueprint
  const correct = Number(firstQ?.marks ?? test.correctMarks ?? bpMarks?.correct ?? 1)
  const wrong = Math.abs(
    Number(firstQ?.negativeMarks ?? test.wrongMarks ?? test.negativeMarking ?? bpMarks?.wrong ?? 0)
  )

  return {
    positiveText: `+${fmt(correct)}`,
    negativeText: wrong > 0 ? `−${fmt(wrong)}` : 'No penalty',
  }
}

export default function Instructions({ test, onStart }) {
  const { questions = [], duration, blueprintSummary } = test

  const totalQuestions =
    test.questionCount ??
    blueprintSummary?.totalQuestions ??
    test.totalQuestions ??
    (questions.length > 0 ? questions.length : parseQuestionCountFromInstructions(test.instructions))

  const { positiveText, negativeText } = formatMarkSummary(blueprintSummary, questions, test)
  const examName = exams.find((e) => e.id === test.exam)?.name ?? test.exam ?? ''
  const contextLine = [examName, test.paperName].filter(Boolean).join(' · ')

  const facts = [
    ['Questions', totalQuestions],
    ['Duration', `${duration} minutes`],
    ...(blueprintSummary?.maxScore != null ? [['Max marks', blueprintSummary.maxScore]] : []),
    ['Correct', positiveText],
    ['Wrong', negativeText],
  ]

  return (
    <div className="mx-auto max-w-3xl space-y-10">
      <div>
        {contextLine && (
          <p className="mb-3 text-xs font-semibold uppercase tracking-[0.2em] text-soft">{contextLine}</p>
        )}
        <h1 className="text-3xl font-semibold tracking-tight md:text-4xl">{test.title}</h1>
      </div>

      <dl className={`grid grid-cols-2 border-y ${DASH} sm:grid-cols-5`}>
        {facts.map(([label, value]) => (
          <div key={label} className="flex min-w-0 flex-col justify-between gap-1 p-4">
            <dt className="text-xs uppercase tracking-[0.12em] text-soft">{label}</dt>
            <dd className="font-display text-lg font-semibold">{value}</dd>
          </div>
        ))}
      </dl>

      {Array.isArray(blueprintSummary?.buckets) && blueprintSummary.buckets.length > 0 && (
        <section>
          <h2 className="mb-4 text-xl font-semibold">Section blueprint</h2>
          <ul className="divide-y divide-subtle border-y border-subtle text-sm">
            {blueprintSummary.buckets.map((bucket, idx) => (
              <li key={`${bucket.label}-${idx}`} className="flex items-center justify-between gap-4 py-2.5">
                <span className="text-bright">{bucket.label}</span>
                <span className="shrink-0 text-soft">
                  {bucket.count} Qs · +{fmt(bucket.marks)}
                  {bucket.negativeMarks > 0 ? ` / −${fmt(bucket.negativeMarks)}` : ' / 0'}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section>
        <h2 className="mb-4 text-xl font-semibold">Before you begin</h2>
        <ul className="list-disc space-y-2 pl-5 text-soft marker:text-bright">
          <li>The timer starts when you press Start test, and the test submits by itself when time is up.</li>
          <li>Choose an option to answer. Use Clear response to remove your choice.</li>
          <li>Save &amp; Next moves on. Mark for Review &amp; Next flags a question to come back to. A marked question that you answered still counts.</li>
          <li>Use the question palette to jump to any question.</li>
          <li>Do not refresh or close the page during the test. Your answers are only kept once you submit.</li>
        </ul>
      </section>

      <section>
        <h2 className="mb-4 text-xl font-semibold">Question palette</h2>
        <Legend />
      </section>

      <button type="button" onClick={onStart} className="btn btn-primary">Start test</button>
    </div>
  )
}