import { useEffect, useState } from 'react'
import { api } from '../../lib/api'
import { DASH } from '../../components/ui'

const RANGES = [
  ['30', 'Last 30 days'],
  ['90', 'Last 90 days'],
  ['365', 'Last year'],
  ['all', 'All time'],
]

const fmtNps = (n) => (n === null || n === undefined ? '—' : `${n > 0 ? '+' : ''}${n}`)

function Stat({ label, value, hint }) {
  return (
    <div className="p-4">
      <dt className="text-xs uppercase tracking-[0.12em] text-soft">{label}</dt>
      <dd className="mt-1 font-display text-2xl font-semibold tabular-nums">{value}</dd>
      {hint && <p className="mt-1 text-xs text-soft">{hint}</p>}
    </div>
  )
}

export default function AdminNps() {
  const [range, setRange] = useState('90')
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let live = true
    setLoading(true)
    setError('')
    api(`/admin/nps?days=${range}`)
      .then((res) => live && setData(res))
      .catch((err) => live && setError(err?.message || 'Failed to load NPS'))
      .finally(() => live && setLoading(false))
    return () => {
      live = false
    }
  }, [range])

  const s = data?.summary
  const maxCount = Math.max(1, ...(data?.distribution ?? []).map((d) => d.count))

  return (
    <div className="space-y-8">
      <div className={`flex flex-wrap items-end justify-between gap-4 border-b ${DASH} pb-4`}>
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-soft">Admin Console</p>
          <h1 className="mt-1 text-2xl font-semibold text-main">Net Promoter Score</h1>
        </div>
        <select
          value={range}
          onChange={(e) => setRange(e.target.value)}
          aria-label="Time range"
          className={`border ${DASH} bg-transparent px-3 py-2 text-sm`}
        >
          {RANGES.map(([value, label]) => (
            <option key={value} value={value}>{label}</option>
          ))}
        </select>
      </div>

      {error && <p className="border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}
      {loading && <p className="text-sm text-soft">Loading NPS…</p>}

      {!loading && data && (
        <>
          <dl className={`grid grid-cols-2 border-y ${DASH} sm:grid-cols-5`}>
            <Stat label="NPS" value={fmtNps(s.nps)} hint={s.total < 30 ? 'Low sample size' : undefined} />
            <Stat label="Responses" value={s.total} />
            <Stat label="Promoters" value={s.promoters} hint="9 to 10" />
            <Stat label="Passives" value={s.passives} hint="7 to 8" />
            <Stat label="Detractors" value={s.detractors} hint="0 to 6" />
          </dl>

          <section>
            <h2 className="mb-4 text-xs font-semibold uppercase tracking-[0.15em] text-soft">Score distribution</h2>
            <div className="flex h-40 items-end gap-2">
              {data.distribution.map((d) => (
                <div key={d.score} className="flex flex-1 flex-col items-center justify-end gap-1">
                  <span className="text-xs tabular-nums text-soft">{d.count}</span>
                  <div
                    className={d.score >= 9 ? 'w-full bg-success' : d.score >= 7 ? 'w-full bg-warning' : 'w-full bg-danger'}
                    style={{ height: `${(d.count / maxCount) * 100}%`, minHeight: d.count ? 4 : 0 }}
                  />
                  <span className="text-xs font-medium">{d.score}</span>
                </div>
              ))}
            </div>
          </section>

          <section>
            <h2 className="mb-3 text-xs font-semibold uppercase tracking-[0.15em] text-soft">By test</h2>
            {data.byTest.length === 0 ? (
              <p className="text-sm text-soft">No responses yet.</p>
            ) : (
              <div className={`overflow-x-auto border ${DASH}`}>
                <table className="w-full border-collapse text-left text-sm">
                  <thead className={`border-b ${DASH} bg-paper/70 text-xs uppercase tracking-[0.12em] text-soft`}>
                    <tr>
                      <th className="px-4 py-3">Test</th>
                      <th className="px-4 py-3">Responses</th>
                      <th className="px-4 py-3">Promoters</th>
                      <th className="px-4 py-3">Detractors</th>
                      <th className="px-4 py-3">NPS</th>
                    </tr>
                  </thead>
                  <tbody className={`divide-y ${DASH}`}>
                    {data.byTest.map((t) => (
                      <tr key={t.testId}>
                        <td className="px-4 py-3">{t.testTitle}</td>
                        <td className="px-4 py-3 tabular-nums">{t.total}</td>
                        <td className="px-4 py-3 tabular-nums">{t.promoters}</td>
                        <td className="px-4 py-3 tabular-nums">{t.detractors}</td>
                        <td className="px-4 py-3 font-semibold tabular-nums">{fmtNps(t.nps)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section>
            <h2 className="mb-3 text-xs font-semibold uppercase tracking-[0.15em] text-soft">Monthly trend</h2>
            {data.trend.length === 0 ? (
              <p className="text-sm text-soft">No responses yet.</p>
            ) : (
              <ul className={`divide-y ${DASH} border-y ${DASH} text-sm`}>
                {data.trend.map((m) => (
                  <li key={m.month} className="flex items-center justify-between py-2.5">
                    <span>{m.month}</span>
                    <span className="text-soft tabular-nums">
                      {m.total} responses · NPS <span className="font-semibold text-main">{fmtNps(m.nps)}</span>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section>
            <h2 className="mb-3 text-xs font-semibold uppercase tracking-[0.15em] text-soft">Recent comments</h2>
            {data.comments.length === 0 ? (
              <p className="text-sm text-soft">No comments yet.</p>
            ) : (
              <ul className="space-y-3">
                {data.comments.map((c) => (
                  <li key={c.id} className={`border ${DASH} p-4`}>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-soft">
                      <span>
                        <span className="font-semibold text-main">{c.studentName}</span> · {c.testTitle}
                      </span>
                      <span>{new Date(c.createdAt).toLocaleDateString()}</span>
                    </div>
                    <p className="mt-2 text-sm">
                      <span
                        className={`mr-2 inline-block px-2 py-0.5 text-xs font-semibold text-white ${
                          c.score >= 9 ? 'bg-success' : c.score >= 7 ? 'bg-warning !text-main' : 'bg-danger'
                        }`}
                      >
                        {c.score}
                      </span>
                      {c.comment}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </div>
  )
}