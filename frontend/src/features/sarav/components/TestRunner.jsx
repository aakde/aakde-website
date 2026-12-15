import { useEffect, useRef, useState } from 'react'
import { DASH } from '../../../components/ui'
import { Legend, STATUS_CLASS, statusOf } from './status'

const fmt = (s) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`
const ghostBtn = 'btn border border-main/30 text-main hover:bg-main/10'

function normalizeMathHtml(raw = '') {
  let s = String(raw)

  // 1. Unescape double-escaped delimiters and backslashes
  s = s.split('\\\\(').join('\\(')
  s = s.split('\\\\)').join('\\)')
  s = s.split('\\\\[').join('\\[')
  s = s.split('\\\\]').join('\\]')
  s = s.replace(/\\\\(?=[A-Za-z{}()[\]])/g, '\\')

  // 2. Repair mangled LaTeX commands from stripped control characters (\r, \n)
  s = s.replace(/\\?\s*ight\b/g, '\\right')
  s = s.replace(/(\s|\\)\beq\b/g, '$1\\neq')
  s = s.replace(/(\s|\\)\bho\b/g, '$1\\rho')
  s = s.replace(/(?<![\\A-Za-z])forall(?![A-Za-z])/g, '\\forall')

  // 3. Collapse newlines/carriage returns inside math blocks so LaTeX stays intact
  s = s.replace(/(\\\(|\\\[)([\s\S]*?)(\\\)|\\\])/g, (_, open, body, close) => {
    const cleanBody = body.replace(/[\r\n]+/g, ' ').trim()
    return `${open}${cleanBody}${close}`
  })

  return s
}

function MathLineText({ text }) {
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

function typesetContainer(el, { clearFirst = false } = {}) {
  const mj = window.MathJax
  if (!el || !mj) return

  if (clearFirst && typeof mj.typesetClear === 'function') {
    mj.typesetClear([el])
  }
  if (typeof mj.typesetPromise === 'function') {
    mj.typesetPromise([el]).catch(() => {})
  } else if (typeof mj.typeset === 'function') {
    mj.typeset([el])
  }
}

export default function TestRunner({ test, onSubmit }) {
  const { questions = [], duration } = test
  const n = questions.length

  const [responses, setResponses] = useState(() =>
    Object.fromEntries(questions.map((q, i) => [q.id, { answer: null, marked: false, visited: i === 0 }]))
  )
  const [cur, setCur] = useState(0)
  const [left, setLeft] = useState(Math.round(duration * 60))
  const [confirming, setConfirming] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [submitFailed, setSubmitFailed] = useState('')
  const [notice, setNotice] = useState(null)

  const responsesRef = useRef(responses)
  responsesRef.current = responses
  const startRef = useRef(Date.now())
  const doneRef = useRef(false)
  const questionBoxRef = useRef(null)

  const finish = async () => {
    console.log('finish called, doneRef =', doneRef.current)
    if (doneRef.current) return
    doneRef.current = true
    setSubmitFailed('')
    setSubmitting(true)
    const timeTaken = Math.min(Math.round(duration * 60), Math.round((Date.now() - startRef.current) / 1000))
    try {
      await onSubmit(responsesRef.current, timeTaken)
    } catch (err) {
      console.error('Submit failed:', err)
      setSubmitFailed(err?.payload?.error || err?.message || 'Could not submit. Please try again.')
      doneRef.current = false
      setSubmitting(false)
    }
  }

  useEffect(() => {
    const end = startRef.current + duration * 60000
    const id = setInterval(() => {
      const remaining = Math.max(0, Math.round((end - Date.now()) / 1000))
      setLeft(remaining)
      if (remaining === 0) finish()
    }, 500)
    return () => clearInterval(id)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const warn = (e) => e.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [])

  const q = questions[cur]
  const r = q ? responses[q.id] : null
  const isLast = cur === n - 1
  const options = Array.isArray(q?.options) ? q.options : []

  useEffect(() => {
    const el = questionBoxRef.current
    if (!el || !q) return

    typesetContainer(el, { clearFirst: true })

    let resizeTimer = null
    const handleResize = () => {
      clearTimeout(resizeTimer)
      resizeTimer = setTimeout(() => {
        typesetContainer(questionBoxRef.current, { clearFirst: false })
      }, 120)
    }

    window.addEventListener('resize', handleResize)
    return () => {
      clearTimeout(resizeTimer)
      window.removeEventListener('resize', handleResize)
    }
  }, [q?.id, options.length])

  if (n === 0 || !q || !r) {
    return (
      <div className={`border ${DASH} p-6 text-center`}>
        <p className="text-soft">No questions available for this test.</p>
      </div>
    )
  }

  const patch = (id, p) => setResponses((all) => ({ ...all, [id]: { ...all[id], ...p } }))
  const go = (i) => {
    const j = Math.max(0, Math.min(n - 1, i))
    setCur(j)
    setNotice(null)
    patch(questions[j].id, { visited: true })
  }

  const saveNext = () => {
    patch(q.id, { marked: false })
    if (!isLast) return go(cur + 1)
    setNotice(
      r.answer == null
        ? { text: 'No option is selected, so this question stays unanswered.', ok: false }
        : { text: 'Answer saved. Press Submit test when you are done.', ok: true }
    )
  }

  const markNext = () => {
    patch(q.id, { marked: true })
    if (!isLast) return go(cur + 1)
    setNotice({ text: 'Marked for review. You can still change your answer before you submit.', ok: true })
  }

  const counts = Object.values(responses).reduce(
    (c, x) => {
      c[statusOf(x)]++
      return c
    },
    { answered: 0, 'answered-marked': 0, marked: 0, 'not-answered': 0, 'not-visited': 0 }
  )
  const answeredTotal = counts.answered + counts['answered-marked']

  return (
    <div className="flex flex-col">
      <style>{`
        [role="radiogroup"] mjx-container,
        [role="radiogroup"] mjx-container * {
          color: #111827 !important;
          fill: #111827 !important;
          opacity: 1 !important;
          visibility: visible !important;
        }
        .question-content {
          overflow-x: auto;
        }
        .question-content table {
          max-width: 100%;
          font-size: 0.875rem;
          border-collapse: collapse;
        }
      `}</style>

      <div className="mb-3 flex items-center justify-between border-b border-line bg-paper/90 py-2">
        <p className="text-sm font-medium text-soft">Question {cur + 1} of {n}</p>
        <p role="timer" className={`font-display text-xl font-semibold tabular-nums md:text-2xl ${left <= 60 ? 'text-danger' : ''}`}>
          {fmt(left)}
        </p>
      </div>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="flex min-w-0 flex-col">
          <div ref={questionBoxRef} className={`question-content min-w-0 border ${DASH} p-4 md:p-5`}>
            <p className="mb-2 text-xs font-semibold uppercase tracking-[0.2em] text-soft">{q.topic}</p>
            <h2
              key={`${q.id}-text`}
              style={{ color: '#0f172a' }}
              className="text-sm font-semibold leading-relaxed sm:text-base"
            >
              <MathLineText text={q.text} />
            </h2>
            <div role="radiogroup" aria-label="Options" className="mt-3.5 grid gap-2">
              {options.map((opt, i) => {
                const selected = r.answer === i
                const optKey = typeof opt === 'string' ? i : (opt.id ?? i)
                const optText = typeof opt === 'string' ? opt : opt.text
                return (
                  <label
                    key={optKey}
                    style={{
                      color: '#111827',
                      backgroundColor: selected ? undefined : '#ffffff',
                      opacity: 1,
                    }}
                    className={`flex cursor-pointer items-start gap-2.5 px-3 py-2.5 transition-colors ${
                      selected
                        ? 'border border-solid border-primary bg-primary/10'
                        : `border ${DASH} hover:bg-slate-50`
                    }`}
                  >
                    <input
                      type="radio"
                      name={q.id}
                      checked={selected}
                      onChange={() => {
                        patch(q.id, { answer: i })
                        setNotice(null)
                      }}
                      className="mt-1 shrink-0 accent-primary"
                    />
                    <span
                      key={`${q.id}-opt-${i}`}
                      style={{ color: '#111827', opacity: 1, visibility: 'visible' }}
                      className="inline-block text-sm font-medium leading-relaxed sm:text-base"
                    >
                      <span style={{ color: '#374151' }} className="mr-1.5 font-semibold">
                        {String.fromCharCode(65 + i)}.
                      </span>
                      <MathLineText text={optText} />
                    </span>
                  </label>
                )
              })}
            </div>
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-2.5">
            <button type="button" className={ghostBtn} onClick={() => go(cur - 1)} disabled={cur === 0}>
              Previous
            </button>
            <button
              type="button"
              className={ghostBtn}
              onClick={() => {
                patch(q.id, { answer: null })
                setNotice(null)
              }}
              disabled={r.answer == null}
            >
              Clear response
            </button>
            <button type="button" className={ghostBtn} onClick={markNext}>
              {isLast ? 'Mark for Review' : <>Mark for Review &amp; Next</>}
            </button>
            <button type="button" className="btn btn-primary" onClick={saveNext}>
              {isLast ? 'Save' : <>Save &amp; Next</>}
            </button>
            {notice?.text && (
              <p role="status" aria-live="polite" className={`ml-1 text-xs font-medium md:text-sm ${notice.ok ? 'text-success' : 'text-soft'}`}>
                {notice.text}
              </p>
            )}
          </div>
        </div>

        <aside className={`flex flex-col justify-between border ${DASH} p-4 md:p-5`}>
          <div>
            <h3 className="mb-3 text-xs font-semibold uppercase tracking-[0.15em]">Question palette</h3>
            <div className="grid grid-cols-5 gap-1.5">
              {questions.map((x, i) => {
                const s = statusOf(responses[x.id])
                return (
                  <button
                    key={x.id}
                    type="button"
                    onClick={() => go(i)}
                    aria-label={`Question ${i + 1}`}
                    aria-current={i === cur ? 'true' : undefined}
                    className={`relative grid h-9 w-9 place-items-center rounded text-xs font-semibold ${STATUS_CLASS[s]} ${i === cur ? 'ring-2 ring-primary ring-offset-2 ring-offset-paper' : ''}`}
                  >
                    {i + 1}
                    {s === 'answered-marked' && <i className="absolute right-0.5 top-0.5 h-2 w-2 rounded-full bg-success" />}
                  </button>
                )
              })}
            </div>
            <div className={`mt-4 border-t ${DASH} pt-3`}>
              <Legend />
            </div>
          </div>
          <button
            type="button"
            className="btn btn-primary mt-4 w-full"
            onClick={() => {
              setSubmitFailed('')
              setConfirming(true)
            }}
          >
            Submit test
          </button>
        </aside>
      </div>

      {confirming && (
        <div role="dialog" aria-modal="true" aria-label="Submit test" className="fixed inset-0 z-20 grid place-items-center bg-deep/60 p-6">
          <div className="w-full max-w-md bg-paper p-8 shadow-2xl">
            <h2 className="text-2xl font-semibold">Submit test?</h2>
            <p className="mt-2 text-soft">You cannot change your answers after submitting.</p>
            <dl className={`mt-6 grid grid-cols-2 gap-y-3 border-y ${DASH} py-5 text-sm`}>
              <dt className="text-soft">Answered</dt>
              <dd className="text-right font-semibold">{answeredTotal}</dd>
              <dt className="text-soft">Not answered</dt>
              <dd className="text-right font-semibold">{counts['not-answered'] + counts.marked}</dd>
              <dt className="text-soft">Not visited</dt>
              <dd className="text-right font-semibold">{counts['not-visited']}</dd>
              <dt className="text-soft">Marked for review</dt>
              <dd className="text-right font-semibold">{counts.marked + counts['answered-marked']}</dd>
            </dl>
            {submitFailed && <p role="alert" className="mt-4 text-sm font-medium text-danger">{submitFailed}</p>}
            <div className="mt-6 flex justify-end gap-3">
              <button type="button" className={ghostBtn} disabled={submitting} onClick={() => setConfirming(false)}>
                Cancel
              </button>
              <button type="button" className="btn btn-primary" disabled={submitting} onClick={finish}>
                {submitting ? 'Submitting…' : 'Submit now'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}