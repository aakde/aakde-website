import { useEffect, useMemo, useRef } from 'react'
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

export default function Result({ test, result, responses, timeTaken, attemptId,onRetake }) {
  const containerRef = useRef(null)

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

  useEffect(() => {
    const el = containerRef.current
    const mj = window.MathJax
    if (!el || !mj) return

    if (typeof mj.typesetClear === 'function') {
      mj.typesetClear([el])
    }
    if (typeof mj.typesetPromise === 'function') {
      mj.typesetPromise([el]).catch(() => {})
    } else if (typeof mj.typeset === 'function') {
      mj.typeset([el])
    }
  }, [test, result, responses])

  const subtitle = [test.title, test.paperName].filter(Boolean).join(' · ')

  return (
    <div ref={containerRef} className="mx-auto max-w-3xl space-y-12">
      <div>
        <p className="mb-3 text-xs font-semibold uppercase tracking-[0.2em] text-soft">
          <MathText text={subtitle} />
        </p>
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

       <NpsPrompt attemptId={attemptId} />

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
                  <div className="h-2 bg-haze">
                    <div className="h-full bg-bright" style={{ width: `${pct}%` }} />
                  </div>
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
            const serverItem = itemByQuestionId.get(q.id)
            const explanation = serverItem?.explanation ?? q.explanation
            const topicLabel = serverItem?.topicName || q.topicName || q.topic || ''
            const testOptions = q.options ?? []
            const correctSet = resolveCorrectSet(q, serverItem, testOptions)
            const hasAnswerKey = correctSet.size > 0 || typeof serverItem?.isCorrect === 'boolean'
            const pickedIndex =
              typeof given === 'number'
                ? given
                : testOptions.findIndex((opt, j) => String(getOptionId(opt, j)) === String(given))

            return (
              <li key={q.id} className={`border ${DASH} p-6`}>
                <p className="mb-2 text-xs font-semibold uppercase tracking-[0.15em] text-soft">
                  Question {i + 1}{topicLabel ? ` · ${topicLabel}` : ''}
                </p>
                <p className="font-semibold">
                  <MathText text={q.text} />
                </p>
                <ul className="mt-4 grid gap-2 text-sm">
                  {testOptions.map((opt, j) => {
                    const optId = getOptionId(opt, j)
                    const isPicked = pickedIndex === j || (hasAnswer && String(optId) === String(given))
                    const isCorrect =
                      correctSet.has(String(optId)) ||
                      correctSet.has(`idx:${j}`) ||
                      (typeof serverItem?.isCorrect === 'boolean' && serverItem.isCorrect && isPicked)
                    const isWrongPick = hasAnswerKey && isPicked && !isCorrect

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
                        {!hasAnswerKey && isPicked && ' (selected)'}
                      </li>
                    )
                  })}
                </ul>
                {!hasAnswer && <p className="mt-3 text-sm text-soft">You did not attempt this question.</p>}
                {explanation && (
                  <p className="mt-4 text-sm text-soft">
                    <span className="font-semibold text-main">Explanation: </span>
                    <MathText text={explanation} />
                  </p>
                )}
              </li>
            )
          })}
        </ol>
      </section>

      <div className="flex flex-wrap gap-3">
        <button type="button" onClick={onRetake} className="btn btn-primary">Retake test</button>
        <Link to="/services/sarav" className="btn border border-main/30 text-main hover:bg-main/10">
          Back to SARAV
        </Link>
      </div>
    </div>
  )
}