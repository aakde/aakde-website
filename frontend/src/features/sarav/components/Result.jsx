import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { DASH } from '../../../components/ui'
import NpsPrompt from './NpsPrompt'

const fmtTime = (s) => `${Math.floor(s / 60)}m ${String(s % 60).padStart(2, '0')}s`

function normalizeMathHtml(raw = '') {
  let s = String(raw)

  s = s.split('\\\\(').join('\\(')
  s = s.split('\\\\)').join('\\)')
  s = s.split('\\\\[').join('\\[')
  s = s.split('\\\\]').join('\\]')
  s = s.replace(/\\\\(?=[A-Za-z{}()[\]])/g, '\\')

  s = s.replace(/\\?\s*ight\b/g, '\\right')
  s = s.replace(/(\s|\\)\beq\b/g, '$1\\neq')
  s = s.replace(/(\s|\\)\bho\b/g, '$1\\rho')
  s = s.replace(/(?<![\\A-Za-z])forall(?![A-Za-z])/g, '\\forall')

  s = s.replace(/(\\\(|\\\[)([\s\S]*?)(\\\)|\\\])/g, (_, open, body, close) => {
    const cleanBody = body.replace(/[\r\n]+/g, ' ').trim()
    return `${open}${cleanBody}${close}`
  })

  return s
}

function MathText({ text }) {
  const lines = normalizeMathHtml(text).split(/<br\s*\/?>/i)
  return (
    <>
      {lines.map((line, idx) => (
        <span key={idx}>
          {idx > 0 && <br />}
          {line}
        </span>
      ))}
    </>
  )
}

function getOptionText(opt) {
  return typeof opt === 'string' ? opt : opt?.text ?? ''
}

function getOptionId(opt, index) {
  return typeof opt === 'string' ? index : opt?.id ?? index
}

function resolveCorrectSet(q, serverItem, options) {
  const set = new Set()

  if (Array.isArray(serverItem?.correctOptionIds) && serverItem.correctOptionIds.length > 0) {
    for (const id of serverItem.correctOptionIds) {
      set.add(String(id))
      const idx = options.findIndex((opt, j) => String(getOptionId(opt, j)) === String(id))
      if (idx >= 0) set.add(`idx:${idx}`)
    }
    return set
  }

  const rawAnswer =
    serverItem?.correctOptionIndex ??
    serverItem?.correctIndex ??
    q?.correctOptionIndex ??
    q?.correctIndex ??
    q?.answer

  if (rawAnswer === undefined || rawAnswer === null || rawAnswer === '') {
    return set
  }

  if (typeof rawAnswer === 'number') {
    set.add(`idx:${rawAnswer}`)
    if (options[rawAnswer] !== undefined) {
      set.add(String(getOptionId(options[rawAnswer], rawAnswer)))
    }
    return set
  }

  const str = String(rawAnswer).trim()
  const letterIdx = /^[A-Da-d]$/.test(str) ? str.toUpperCase().charCodeAt(0) - 65 : -1
  if (letterIdx >= 0 && letterIdx < options.length) {
    set.add(`idx:${letterIdx}`)
    set.add(String(getOptionId(options[letterIdx], letterIdx)))
    return set
  }

  set.add(str)
  const matchedIdx = options.findIndex((opt, j) => {
    const idMatch = String(getOptionId(opt, j)) === str
    const textMatch = typeof opt === 'object' && opt !== null && String(opt.text ?? '') === str
    return idMatch || textMatch
  })
  if (matchedIdx >= 0) {
    set.add(`idx:${matchedIdx}`)
  }

  return set
}

const FILTERS = [
  ['all', 'All'],
  ['wrong', 'Wrong'],
  ['skipped', 'Skipped'],
  ['correct', 'Correct'],
]

const chipStyle = {
  correct: 'border-success bg-success/15 text-success',
  wrong: 'border-danger bg-danger/15 text-danger',
  skipped: 'border-main/25 text-soft',
}

export default function Result({ test, result, responses, timeTaken, attemptId, onRetake }) {
  const containerRef = useRef(null)
  const [tab, setTab] = useState('overview')
  const [filter, setFilter] = useState('all')
  const [current, setCurrent] = useState(0)

  const correct = result.correctCount ?? result.correct ?? 0
  const wrong = result.wrongCount ?? result.wrong ?? 0
  const skipped = result.skippedCount ?? result.skipped ?? 0
  const attempted = correct + wrong
  const accuracy = result.accuracy ?? (attempted > 0 ? Math.round((correct / attempted) * 100) : 0)

  const stats = [
    ['Correct', correct],
    ['Wrong', wrong],
    ['Skipped', skipped],
    ['Accuracy', `${accuracy}%`],
    ['Time', fmtTime(timeTaken ?? 0)],
  ]

  const itemByQuestionId = useMemo(
    () => new Map((result.items ?? []).map((item) => [item.questionId, item])),
    [result.items]
  )

  const topics = useMemo(() => {
    if (result.byTopic && Object.keys(result.byTopic).length > 0) {
      return Object.entries(result.byTopic).filter(
        ([topic]) => topic && topic !== 'undefined' && topic !== 'null'
      )
    }
    const grouped = new Map()
    for (const q of test.questions ?? []) {
      const serverItem = itemByQuestionId.get(q.id)
      const label = serverItem?.topicName || q.topicName || q.topic
      if (!label) continue
      const entry = grouped.get(label) ?? { correct: 0, total: 0 }
      entry.total += 1
      if (serverItem?.isCorrect) entry.correct += 1
      grouped.set(label, entry)
    }
    return Array.from(grouped.entries())
  }, [result.byTopic, test.questions, itemByQuestionId])

  // One row per question, with its status worked out once
  const rows = useMemo(
    () =>
      (test.questions ?? []).map((q, i) => {
        const given = responses?.[q.id]?.answer
        const hasAnswer = given !== undefined && given !== null && given !== ''
        const serverItem = itemByQuestionId.get(q.id)
        const options = q.options ?? []
        const correctSet = resolveCorrectSet(q, serverItem, options)
        const pickedIndex =
          typeof given === 'number'
            ? given
            : options.findIndex((opt, j) => String(getOptionId(opt, j)) === String(given))
        const hasAnswerKey = correctSet.size > 0 || typeof serverItem?.isCorrect === 'boolean'

        let status = 'skipped'
        if (hasAnswer) {
          if (typeof serverItem?.isCorrect === 'boolean') {
            status = serverItem.isCorrect ? 'correct' : 'wrong'
          } else {
            const pickedId =
              pickedIndex >= 0 ? String(getOptionId(options[pickedIndex], pickedIndex)) : String(given)
            status = correctSet.has(pickedId) || correctSet.has(`idx:${pickedIndex}`) ? 'correct' : 'wrong'
          }
        }
        return { q, i, given, hasAnswer, serverItem, options, correctSet, pickedIndex, hasAnswerKey, status }
      }),
    [test.questions, responses, itemByQuestionId]
  )

  const counts = useMemo(() => {
    const c = { all: rows.length, correct: 0, wrong: 0, skipped: 0 }
    rows.forEach((r) => {
      c[r.status] += 1
    })
    return c
  }, [rows])

  const filtered = rows.filter((r) => filter === 'all' || r.status === filter)
  const pos = Math.min(current, Math.max(filtered.length - 1, 0))
  const active = filtered[pos]

  useEffect(() => {
    const el = containerRef.current
    const mj = window.MathJax
    if (!el || !mj) return
    if (typeof mj.typesetClear === 'function') mj.typesetClear([el])
    if (typeof mj.typesetPromise === 'function') mj.typesetPromise([el]).catch(() => {})
    else if (typeof mj.typeset === 'function') mj.typeset([el])
  }, [test, result, responses, tab, filter, pos])

  const subtitle = [test.title, test.paperName].filter(Boolean).join(' · ')

  const tabBtn = (id, label) => (
    <button
      type="button"
      onClick={() => setTab(id)}
      aria-pressed={tab === id}
      className={`border-b-2 px-1 py-3 text-sm font-medium transition ${
        tab === id ? 'border-accent text-main' : 'border-transparent text-soft hover:text-main'
      }`}
    >
      {label}
    </button>
  )

  const activeTopic =
    active && (active.serverItem?.topicName || active.q.topicName || active.q.topic)
  const activeExplanation = active && (active.serverItem?.explanation ?? active.q.explanation)

  return (
    <div ref={containerRef} className="mx-auto max-w-3xl space-y-8">
      {/* Header: score and actions together, so no scrolling to reach the buttons */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="mb-2 text-xs font-semibold uppercase tracking-[0.2em] text-soft">
            <MathText text={subtitle} />
          </p>
          <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">Your result</h1>
          <p className="mt-3 font-display text-5xl font-bold tracking-tight text-accent">
            {result.score} <span className="text-xl font-semibold text-soft">/ {result.maxScore}</span>
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          <button type="button" onClick={onRetake} className="btn btn-primary px-5 py-2.5 text-sm">
            Retake test
          </button>
          <Link
            to="/services/sarav"
            className="btn border border-main/30 px-5 py-2.5 text-sm text-main hover:bg-main/10"
          >
            Back to SARAV
          </Link>
        </div>
      </div>

      <dl className={`grid grid-cols-2 border-y ${DASH} sm:grid-cols-5`}>
        {stats.map(([label, value]) => (
          <div key={label} className="p-3">
            <dt className="text-xs uppercase tracking-[0.12em] text-soft">{label}</dt>
            <dd className="mt-1 font-display text-lg font-semibold">{value}</dd>
          </div>
        ))}
      </dl>

      <div className={`flex gap-6 border-b ${DASH}`}>
        {tabBtn('overview', 'Overview')}
        {tabBtn('review', `Review answers (${rows.length})`)}
      </div>

      {tab === 'overview' && (
        <div className="space-y-10">
          <NpsPrompt attemptId={attemptId} />

          {topics.length > 0 && (
            <section>
              <h2 className="mb-5 text-lg font-semibold">Topic-wise analysis</h2>
              <ul className="space-y-4">
                {topics.map(([topic, t]) => {
                  const pct = t.total > 0 ? (t.correct / t.total) * 100 : 0
                  return (
                    <li key={topic}>
                      <div className="mb-1.5 flex justify-between text-sm">
                        <span className="font-medium">{topic}</span>
                        <span className="text-soft">
                          {t.correct} / {t.total} correct
                        </span>
                      </div>
                      <div className="h-2 bg-haze">
                        <div className="h-full bg-bright" style={{ width: `${pct}%` }} />
                      </div>
                    </li>
                  )
                })}
              </ul>
            </section>
          )}
        </div>
      )}

      {tab === 'review' && (
        <section className="space-y-6">
          {/* Filters */}
          <div className="flex flex-wrap gap-2">
            {FILTERS.map(([id, label]) => (
              <button
                key={id}
                type="button"
                aria-pressed={filter === id}
                onClick={() => {
                  setFilter(id)
                  setCurrent(0)
                }}
                className={`border px-3 py-1.5 text-xs font-semibold transition ${
                  filter === id
                    ? 'border-accent bg-accent text-accent-ink'
                    : 'border-main/25 text-main/80 hover:bg-main/10'
                }`}
              >
                {label} ({counts[id]})
              </button>
            ))}
          </div>

          {filtered.length === 0 ? (
            <p className="text-sm text-soft">No questions in this group.</p>
          ) : (
            <>
              {/* Question palette */}
              <div className="flex flex-wrap gap-2" role="group" aria-label="Question navigator">
                {filtered.map((r, idx) => (
                  <button
                    key={r.q.id}
                    type="button"
                    onClick={() => setCurrent(idx)}
                    aria-label={`Question ${r.i + 1}, ${r.status}`}
                    aria-current={idx === pos ? 'true' : undefined}
                    className={`h-9 w-9 border text-xs font-semibold transition ${chipStyle[r.status]} ${
                      idx === pos ? 'ring-2 ring-accent ring-offset-1' : ''
                    }`}
                  >
                    {r.i + 1}
                  </button>
                ))}
              </div>

              {/* Active question */}
              <article className={`border ${DASH} p-5 md:p-6`}>
                <p className="mb-2 text-xs font-semibold uppercase tracking-[0.15em] text-soft">
                  Question {active.i + 1}
                  {activeTopic ? ` · ${activeTopic}` : ''}
                </p>
                <p className="font-semibold">
                  <MathText text={active.q.text} />
                </p>

                <ul className="mt-4 grid gap-2 text-sm">
                  {active.options.map((opt, j) => {
                    const optId = getOptionId(opt, j)
                    const isPicked =
                      active.pickedIndex === j ||
                      (active.hasAnswer && String(optId) === String(active.given))
                    const isCorrect =
                      active.correctSet.has(String(optId)) ||
                      active.correctSet.has(`idx:${j}`) ||
                      (active.serverItem?.isCorrect === true && isPicked)
                    const isWrongPick = active.hasAnswerKey && isPicked && !isCorrect

                    return (
                      <li
                        key={optId}
                        className={`px-3 py-2 ${
                          isCorrect
                            ? 'border border-success bg-success/10 font-semibold text-success'
                            : isWrongPick
                              ? 'border border-danger bg-danger/10 font-semibold text-danger'
                              : isPicked
                                ? 'border border-main/40 font-medium'
                                : `border ${DASH}`
                        }`}
                      >
                        {String.fromCharCode(65 + j)}. <MathText text={getOptionText(opt)} />
                        {isCorrect && ' (correct answer)'}
                        {isWrongPick && ' (your answer)'}
                        {!active.hasAnswerKey && isPicked && ' (selected)'}
                      </li>
                    )
                  })}
                </ul>

                {!active.hasAnswer && (
                  <p className="mt-3 text-sm text-soft">You did not attempt this question.</p>
                )}

                {activeExplanation && (
                  <details className="mt-4 text-sm" open>
                    <summary className="cursor-pointer font-semibold text-main">Explanation</summary>
                    <p className="mt-2 text-soft">
                      <MathText text={activeExplanation} />
                    </p>
                  </details>
                )}
              </article>

              {/* Previous / Next */}
              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => setCurrent(pos - 1)}
                  disabled={pos === 0}
                  className="btn border border-main/30 px-4 py-2 text-sm text-main hover:bg-main/10 disabled:opacity-40"
                >
                  Previous
                </button>
                <span className="text-xs text-soft">
                  {pos + 1} of {filtered.length}
                </span>
                <button
                  type="button"
                  onClick={() => setCurrent(pos + 1)}
                  disabled={pos >= filtered.length - 1}
                  className="btn btn-primary px-4 py-2 text-sm disabled:opacity-40"
                >
                  Next
                </button>
              </div>
            </>
          )}
        </section>
      )}
    </div>
  )
}