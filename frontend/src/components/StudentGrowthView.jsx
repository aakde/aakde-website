import { useEffect, useMemo, useState } from 'react'
import { DASH } from './ui'

function fmtDelta(v) {
  if (v === null || v === undefined || Number.isNaN(Number(v))) return 'N/A'
  const n = Number(v)
  return `${n > 0 ? '+' : ''}${n.toFixed(1)}%`
}

function fmtPts(v) {
  if (v === null || v === undefined || Number.isNaN(Number(v))) return '-'
  const n = Number(v)
  return `${n > 0 ? '+' : ''}${n.toFixed(1)} pts`
}

const tone = (v) =>
  v === null || v === undefined
    ? 'text-main'
    : v > 0
      ? 'text-success'
      : v < 0
        ? 'text-danger'
        : 'text-main'

function Stat({ label, value, hint, className = 'text-main' }) {
  return (
    <div>
      <dt className="text-xs uppercase tracking-[0.12em] text-soft">{label}</dt>
      <dd className={`mt-1 font-display text-2xl font-bold ${className}`}>{value}</dd>
      <p className="mt-1 text-xs text-soft">{hint}</p>
    </div>
  )
}

function TrendSvg({ timeline }) {
  if (!timeline?.length) {
    return <p className="text-sm text-soft">No submitted attempts in this window yet.</p>
  }

  const w = 720
  const h = 210
  const pad = { top: 16, right: 16, bottom: 28, left: 42 }
  const pw = w - pad.left - pad.right
  const ph = h - pad.top - pad.bottom

  const MIN = -20
  const x = (i) =>
    timeline.length === 1 ? pad.left + pw / 2 : pad.left + (i / (timeline.length - 1)) * pw
  const y = (pct) =>
    pad.top + ph - ((Math.max(MIN, Math.min(100, Number(pct ?? 0))) - MIN) / (100 - MIN)) * ph

  const scorePts = timeline.map((d, i) => `${x(i)},${y(d.scorePct)}`).join(' ')
  const rollPts = timeline
    .map((d, i) => `${x(i)},${y(d.rolling3AvgPct ?? d.scorePct)}`)
    .join(' ')

  return (
    <div className="overflow-x-auto">
      <svg viewBox={`0 0 ${w} ${h}`} className="h-auto w-full min-w-[34rem]">
        {[-20, 0, 25, 50, 75, 100].map((tick) => {
          const ty = y(tick)
          return (
            <g key={tick}>
              <line
                x1={pad.left}
                y1={ty}
                x2={w - pad.right}
                y2={ty}
                stroke="currentColor"
                strokeOpacity="0.14"
                strokeDasharray="3 3"
              />
              <text x={pad.left - 8} y={ty + 4} textAnchor="end" fontSize="11" fill="currentColor" opacity="0.6">
                {tick}%
              </text>
            </g>
          )
        })}
        <polyline fill="none" stroke="currentColor" strokeOpacity="0.4" strokeWidth="2" strokeDasharray="5 4" points={rollPts} />
        <polyline fill="none" stroke="currentColor" strokeWidth="2.5" points={scorePts} />
        {timeline.map((d, i) => (
          <circle key={d.attemptId} cx={x(i)} cy={y(d.scorePct)} r="3.5" fill="currentColor">
            <title>{`${d.testTitle}: ${d.scorePct}% (3-test avg ${d.rolling3AvgPct}%)`}</title>
          </circle>
        ))}
      </svg>
      <div className="mt-2 flex flex-wrap gap-5 text-xs text-soft">
        <span>Solid line: Attempt score %</span>
        <span>Dashed line: Rolling 3-test average</span>
      </div>
    </div>
  )
}

export default function StudentGrowthView({
  mode = 'student', // 'student' | 'admin'
  userId = '',
  students = [],
  onSelectStudent,
  exams = [],
  fetchGrowth, // optional custom fetcher (e.g. axios/api helper with auth header)
  hideDiagnostic = false,
  hideAttemptLog = false,
  attempts = [], // optional attemptHistory passed from AdminStudents
}) {
  const [examSlug, setExamSlug] = useState('')
  const [days, setDays] = useState('90')
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const endpoint = useMemo(() => {
    if (mode === 'admin') {
      if (!userId) return null
      return `/api/admin/students/${encodeURIComponent(userId)}/growth`
    }
    return '/api/me/growth'
  }, [mode, userId])

  useEffect(() => {
    if (!endpoint) {
      setData(null)
      return
    }
    let live = true
    setLoading(true)
    setError('')

    const qs = new URLSearchParams({ days })
    if (examSlug) qs.set('examSlug', examSlug)
    const url = `${endpoint}?${qs.toString()}`

    const run =
      typeof fetchGrowth === 'function'
        ? fetchGrowth(url)
        : fetch(url, { credentials: 'include' }).then(async (r) => {
            if (!r.ok) throw new Error(`Failed to load growth (${r.status})`)
            return r.json()
          })

    run
      .then((json) => {
        if (live) setData(json)
      })
      .catch((e) => {
        if (live) setError(e.message || 'Unable to load growth data')
      })
      .finally(() => {
        if (live) setLoading(false)
      })

    return () => {
      live = false
    }
  }, [endpoint, examSlug, days, fetchGrowth])

  const summary = data?.summary ?? {}
  const timeline = data?.timeline ?? []
  const topics = data?.topics ?? []
  const attemptRows = useMemo(() => {
    if (Array.isArray(data?.attempts) && data.attempts.length > 0) return data.attempts
    if (Array.isArray(attempts) && attempts.length > 0) return attempts
    return timeline.map((d, i) => ({
      id: d.attemptId ?? i,
      attemptNumber: i + 1,
      testTitle: d.testTitle ?? 'Practice Test',
      score: d.score,
      maxScore: d.maxScore,
      accuracy: d.scorePct,
      deltaVsPrev: i > 0 && timeline[i - 1]?.scorePct != null && d.scorePct != null
        ? Number((d.scorePct - timeline[i - 1].scorePct).toFixed(1))
        : null,
      submittedAt: d.submittedAt ?? null,
    }))
  }, [data?.attempts, attempts, timeline])

  return (
    <section className={`border ${DASH} bg-white p-6 space-y-6`}>
      <div className="flex flex-wrap items-end justify-between gap-4">
        {!hideDiagnostic && (
          <div>
            <h2 className="text-xl font-semibold">
              {mode === 'admin' ? 'Student growth' : 'My growth trajectory'}
            </h2>
          </div>
        )}

        <div className="flex flex-wrap gap-2">
          {mode === 'admin' && students.length > 0 && (
            <select
              value={userId}
              onChange={(e) => onSelectStudent?.(e.target.value)}
              className={`border ${DASH} bg-white px-3 py-2 text-sm`}
            >
              <option value="">Select student</option>
              {students.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name || s.email || s.id}
                </option>
              ))}
            </select>
          )}

          {exams.length > 0 && (
            <select
              value={examSlug}
              onChange={(e) => setExamSlug(e.target.value)}
              className={`border ${DASH} bg-white px-3 py-2 text-sm`}
            >
              <option value="">All exams</option>
              {exams.map((ex) => (
                <option key={ex.slug || ex.id} value={ex.slug || ex.id}>
                  {ex.name || ex.slug}
                </option>
              ))}
            </select>
          )}

          <select
            value={days}
            onChange={(e) => setDays(e.target.value)}
            className={`border ${DASH} bg-white px-3 py-2 text-sm`}
          >
            <option value="30">Last 30 days</option>
            <option value="90">Last 90 days</option>
            <option value="365">Last 1 year</option>
            <option value="all">All time</option>
          </select>
        </div>
      </div>

      {mode === 'admin' && !userId && (
        <p className="text-sm text-soft">Choose a student to inspect their growth history.</p>
      )}
      {error && <p className="text-sm text-red-600">{error}</p>}
      {loading && <p className="text-sm text-soft">Loading growth metrics…</p>}

      {!loading && data && (
        <>
          <dl className={`grid grid-cols-2 gap-4 border-y ${DASH} py-4 md:grid-cols-4`}>
            <Stat
              label="Latest score"
              value={summary.latestScorePct != null ? `${summary.latestScorePct}%` : '-'}
              hint="Marks in your last test. Below 0% means wrong answers cost more than right ones earned."
            />
            <Stat
              label="Change since last test"
              value={fmtPts(summary.deltaVsPreviousPct)}
              className={tone(summary.deltaVsPreviousPct)}
              hint="Percentage points higher or lower than the test before."
            />
            <Stat
              label="Change since first test"
              value={summary.totalAttempts >= 3 ? fmtPts(summary.deltaVsBaselinePct) : '-'}
              className={summary.totalAttempts >= 3 ? tone(summary.deltaVsBaselinePct) : 'text-main'}
              hint={summary.totalAttempts >= 3 ? 'Your progress since you started.' : 'Appears after 3 tests.'}
            />
            <Stat
              label="Accuracy on attempted"
              value={summary.topicMasteryPct != null ? `${summary.topicMasteryPct}%` : '-'}
              className="text-accent"
              hint="Right answers out of the questions you attempted. Skipped ones are not counted."
            />
          </dl>

          {(() => {
            const d = summary.deltaVsPreviousPct
            const weakest = topics.find((t) => t.attempted >= 3 && t.accuracyPct != null)
            let msg = 'Take at least two tests to see how you are progressing.'
            if (timeline.length >= 2 && d != null) {
              msg =
                d > 0
                  ? `Your latest test was ${d.toFixed(1)} points higher than the previous one. Keep it up.`
                  : d < 0
                    ? `Your latest test was ${Math.abs(d).toFixed(1)} points lower than the previous one. Tests differ in difficulty, so check your weak topics below.`
                    : 'Your latest score matches your previous test.'
            }
            return (
              <p className="text-sm text-main">
                {msg}
                {weakest && mode === 'student' && (
                  <>
                    {' '}
                    Focus on <strong>{weakest.topicLabel}</strong> ({weakest.accuracyPct}% correct).
                  </>
                )}
              </p>
            )
          })()}

          <TrendSvg timeline={timeline} />

          {mode === 'admin' && !hideAttemptLog && attemptRows.length > 0 && (
            <div className="overflow-x-auto">
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-[0.15em] text-soft">
                Attempt growth log
              </h3>
              <table className="w-full min-w-[36rem] text-left text-sm">
                <thead>
                  <tr className={`border-y ${DASH} text-xs uppercase tracking-[0.12em] text-soft`}>
                    <th className="py-2 pr-4">#</th>
                    <th className="py-2 pr-4">Test</th>
                    <th className="py-2 pr-4">Score</th>
                    <th className="py-2 pr-4">Accuracy</th>
                    <th className="py-2 pr-4">Delta vs Prev</th>
                    <th className="py-2">Submitted</th>
                  </tr>
                </thead>
                <tbody>
                  {attemptRows.map((att, idx) => (
                    <tr key={att.id ?? idx} className={`border-b ${DASH}`}>
                      <td className="py-2 pr-4 tabular-nums">{att.attemptNumber ?? idx + 1}</td>
                      <td className="py-2 pr-4 font-medium text-main">{att.testTitle}</td>
                      <td className="py-2 pr-4 tabular-nums">
                        {att.score != null && att.maxScore != null ? `${att.score} / ${att.maxScore}` : '-'}
                      </td>
                      <td className="py-2 pr-4 tabular-nums">
                        {att.accuracy != null ? `${att.accuracy}%` : '-'}
                      </td>
                      <td className="py-2 pr-4 tabular-nums">{fmtDelta(att.deltaVsPrev)}</td>
                      <td className="py-2 text-xs text-soft">
                        {att.submittedAt ? new Date(att.submittedAt).toLocaleDateString() : '-'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div className="overflow-x-auto">
            <table className="w-full min-w-[36rem] text-left text-sm">
              <thead>
                <tr className={`border-y ${DASH} text-xs uppercase tracking-[0.12em] text-soft`}>
                  <th className="py-2.5 pr-4">Topic</th>
                  <th className="py-2.5 pr-4">Attempted</th>
                  <th className="py-2.5 pr-4">Correct</th>
                  <th className="py-2.5 pr-4">Accuracy</th>
                  {mode === 'admin' && <th className="py-2.5">Intervention</th>}
                </tr>
              </thead>
              <tbody>
                {topics.length === 0 ? (
                  <tr>
                    <td colSpan={mode === 'admin' ? 5 : 4} className="py-4 text-soft">
                      No topic-level attempt items recorded yet.
                    </td>
                  </tr>
                ) : (
                  topics.map((t) => (
                    <tr key={t.topicId} className={`border-b ${DASH}`}>
                      <td className="py-2.5 pr-4 font-medium text-main">{t.topicLabel}</td>
                      <td className="py-2.5 pr-4 text-soft">{t.attempted}</td>
                      <td className="py-2.5 pr-4 text-soft">{t.correct}</td>
                      <td className="py-2.5 pr-4 font-semibold text-main">
                        {t.accuracyPct != null ? `${t.accuracyPct}%` : '-'}
                      </td>
                      {mode === 'admin' && (
                        <td className="py-2.5 text-soft">
                          {(t.accuracyPct ?? 0) < 50 ? 'Needs review' : 'On track'}
                        </td>
                      )}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  )
}