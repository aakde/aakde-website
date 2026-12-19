import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { api } from '../../lib/api'
import { DASH } from '../../components/ui'
import StudentGrowthView from '../../components/StudentGrowthView'

const PAGE_SIZE = 10

function fmtPts(val) {
  if (val === null || val === undefined || Number.isNaN(Number(val))) return '—'
  const n = Number(val)
  return `${n > 0 ? '+' : ''}${n.toFixed(1)} pts`
}

const tone = (v) =>
  v === null || v === undefined || Number.isNaN(Number(v))
    ? 'text-soft'
    : v > 0
      ? 'text-success'
      : v < 0
        ? 'text-danger'
        : 'text-main'

function fmtDate(value) {
  if (!value) return '—'
  const text = String(value).replace(' ', 'T')
  const hasZone = /(Z|[+-]\d{2}(:?\d{2})?)$/i.test(text.slice(10))
  const d = new Date(hasZone ? text : `${text}Z`)
  if (Number.isNaN(d.getTime())) return '—'
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
}

const displayName = (s) => s?.name?.trim() || s?.email || 'Student'

function dedupeStudents(list = []) {
  const seen = new Map()
  for (const s of list) {
    const key = s?.id || String(s?.email ?? '').trim().toLowerCase()
    if (!key || seen.has(key)) continue
    seen.set(key, s)
  }
  return Array.from(seen.values())
}

const SORTS = {
  attempts: 'Most attempts',
  growth: 'Best growth',
  name: 'Name A–Z',
}

export default function AdminStudents() {
  const [students, setStudents] = useState([])
  const [selectedUserId, setSelectedUserId] = useState('')
  const [exams, setExams] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const [query, setQuery] = useState('')
  const [sort, setSort] = useState('attempts')
  const [onlyActive, setOnlyActive] = useState(false)
  const [page, setPage] = useState(1)
  const detailRef = useRef(null)

  useEffect(() => {
    let live = true
    setLoading(true)
    setError('')

    Promise.all([api('/admin/students'), api('/exams').catch(() => ({ exams: [] }))])
      .then(([stuRes, examRes]) => {
        if (!live) return
        const list = dedupeStudents(stuRes?.students ?? stuRes ?? [])
        setStudents(list)
        const first = list.find((s) => (s.attemptCount ?? 0) > 0) ?? list[0]
        if (first) setSelectedUserId((prev) => prev || first.id)
        setExams(examRes?.exams ?? examRes ?? [])
      })
      .catch((err) => {
        if (live) setError(err?.message || 'Failed to load students')
      })
      .finally(() => {
        if (live) setLoading(false)
      })

    return () => {
      live = false
    }
  }, [])

  useEffect(() => {
    setPage(1)
  }, [query, sort, onlyActive])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    const list = students.filter((s) => {
      if (onlyActive && (s.attemptCount ?? 0) === 0) return false
      if (!q) return true
      return `${s.name ?? ''} ${s.email ?? ''}`.toLowerCase().includes(q)
    })
    const byName = (a, b) => displayName(a).localeCompare(displayName(b))
    return [...list].sort((a, b) => {
      if (sort === 'name') return byName(a, b)
      if (sort === 'growth') {
        const ga = a.overallGrowth ?? -Infinity
        const gb = b.overallGrowth ?? -Infinity
        return gb - ga || byName(a, b)
      }
      return (b.attemptCount ?? 0) - (a.attemptCount ?? 0) || byName(a, b)
    })
  }, [students, query, sort, onlyActive])

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const safePage = Math.min(page, pageCount)
  const pageRows = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE)

  const selectedStudent = useMemo(
    () => students.find((s) => s.id === selectedUserId) ?? null,
    [students, selectedUserId]
  )

  const fetchGrowth = useCallback((url) => {
    const path = url.startsWith('/api') ? url.slice(4) : url
    return api(path)
  }, [])

  const select = (id) => {
    setSelectedUserId(id)
    // On phones the detail sits below the list, so bring it into view
    if (window.innerWidth < 1024) {
      setTimeout(() => detailRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50)
    }
  }

  const history = selectedStudent?.attemptHistory ?? []
  const submitted = history.filter((a) => a.status === 'SUBMITTED')

  return (
    <div className="space-y-6">
      <div className={`flex flex-wrap items-end justify-between gap-4 border-b ${DASH} pb-4`}>
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-soft">Admin Console</p>
          <h1 className="mt-1 text-2xl font-semibold text-main">Students</h1>
        </div>
        <span className="text-xs uppercase tracking-[0.15em] text-soft">
          {students.length} {students.length === 1 ? 'student' : 'students'}
        </span>
      </div>

      {error && (
        <p role="alert" className="border border-danger/40 bg-danger/10 px-4 py-3 text-sm text-danger">
          {error}
        </p>
      )}

      {loading ? (
        <p role="status" className="text-sm text-soft">Loading students…</p>
      ) : students.length === 0 ? (
        <p className="text-sm text-soft">No students have registered yet.</p>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[22rem_minmax(0,1fr)] lg:items-start">
          {/* ---------- Student list ---------- */}
          <aside className={`border ${DASH} bg-white`}>
            <div className={`space-y-3 border-b ${DASH} p-3`}>
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search name or email"
                aria-label="Search students"
                className={`w-full border ${DASH} bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400`}
              />
              <div className="flex items-center justify-between gap-2">
                <select
                  value={sort}
                  onChange={(e) => setSort(e.target.value)}
                  aria-label="Sort students"
                  className={`border ${DASH} bg-white px-2 py-1.5 text-xs`}
                >
                  {Object.entries(SORTS).map(([id, label]) => (
                    <option key={id} value={id}>{label}</option>
                  ))}
                </select>
                <label className="flex cursor-pointer items-center gap-1.5 text-xs text-soft">
                  <input
                    type="checkbox"
                    checked={onlyActive}
                    onChange={(e) => setOnlyActive(e.target.checked)}
                  />
                  Has attempts
                </label>
              </div>
            </div>

            {filtered.length === 0 ? (
              <p className="p-4 text-sm text-soft">No students match.</p>
            ) : (
              <ul className={`max-h-[60vh] divide-y ${DASH} overflow-y-auto`}>
                {pageRows.map((stu) => {
                  const isSelected = stu.id === selectedUserId
                  return (
                    <li key={stu.id}>
                      <button
                        type="button"
                        onClick={() => select(stu.id)}
                        aria-current={isSelected ? 'true' : undefined}
                        className={`flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors ${
                          isSelected ? 'bg-accent/10' : 'hover:bg-main/5'
                        }`}
                      >
                        <span className="min-w-0">
                          <span className="block truncate text-sm font-semibold text-main">
                            {displayName(stu)}
                          </span>
                          {stu.name?.trim() && (
                            <span className="block truncate text-xs text-soft">{stu.email}</span>
                          )}
                        </span>
                        <span className="shrink-0 text-right">
                          <span className="block text-sm font-medium tabular-nums text-main">
                            {stu.attemptCount ?? 0}
                          </span>
                          <span className={`block text-xs tabular-nums ${tone(stu.overallGrowth)}`}>
                            {fmtPts(stu.overallGrowth)}
                          </span>
                        </span>
                      </button>
                    </li>
                  )
                })}
              </ul>
            )}

            <div className={`flex items-center justify-between border-t ${DASH} px-3 py-2 text-xs text-soft`}>
              <button
                type="button"
                onClick={() => setPage(safePage - 1)}
                disabled={safePage <= 1}
                className="px-2 py-1 font-medium text-main disabled:opacity-40"
              >
                ← Prev
              </button>
              <span className="tabular-nums">
                Page {safePage} of {pageCount} · {filtered.length} shown
              </span>
              <button
                type="button"
                onClick={() => setPage(safePage + 1)}
                disabled={safePage >= pageCount}
                className="px-2 py-1 font-medium text-main disabled:opacity-40"
              >
                Next →
              </button>
            </div>
            <p className={`border-t ${DASH} px-3 py-2 text-[11px] text-soft`}>
              Right column: attempts, then change from first to latest test.
            </p>
          </aside>

          {/* ---------- Selected student ---------- */}
          <div ref={detailRef} className="min-w-0 scroll-mt-20 space-y-5">
            {!selectedStudent ? (
              <p className="text-sm text-soft">Select a student to see their progress.</p>
            ) : (
              <>
                <section className={`border ${DASH} bg-white p-5`}>
                  <h2 className="text-lg font-semibold text-main">{displayName(selectedStudent)}</h2>
                  {selectedStudent.name?.trim() && (
                    <p className="text-xs text-soft">{selectedStudent.email}</p>
                  )}
                  <dl className={`mt-4 grid grid-cols-3 gap-4 border-t ${DASH} pt-4`}>
                    <div>
                      <dt className="text-xs uppercase tracking-[0.12em] text-soft">Attempts</dt>
                      <dd className="mt-1 font-display text-2xl font-bold tabular-nums">{history.length}</dd>
                    </div>
                    <div>
                      <dt className="text-xs uppercase tracking-[0.12em] text-soft">Submitted</dt>
                      <dd className="mt-1 font-display text-2xl font-bold tabular-nums">{submitted.length}</dd>
                    </div>
                    <div>
                      <dt className="text-xs uppercase tracking-[0.12em] text-soft">First → latest</dt>
                      <dd className={`mt-1 font-display text-2xl font-bold tabular-nums ${tone(selectedStudent.overallGrowth)}`}>
                        {fmtPts(selectedStudent.overallGrowth)}
                      </dd>
                    </div>
                  </dl>
                </section>

                <section className={`border ${DASH} bg-white p-5`}>
                  <h3 className="mb-3 text-xs font-semibold uppercase tracking-[0.15em] text-soft">
                    All attempts
                  </h3>
                  {history.length === 0 ? (
                    <p className="text-sm text-soft">No attempts yet.</p>
                  ) : (
                    <div className={`max-h-72 overflow-auto border ${DASH}`}>
                      <table className="w-full min-w-[34rem] border-collapse text-left text-sm">
                        <thead className="sticky top-0 bg-paper text-xs uppercase tracking-[0.12em] text-soft">
                          <tr>
                            <th className="px-3 py-2">#</th>
                            <th className="px-3 py-2">Test</th>
                            <th className="px-3 py-2">Status</th>
                            <th className="px-3 py-2">Score</th>
                            <th className="px-3 py-2">Score %</th>
                            <th className="px-3 py-2">Change</th>
                            <th className="px-3 py-2">Date</th>
                          </tr>
                        </thead>
                        <tbody className={`divide-y ${DASH}`}>
                          {history.map((att) => (
                            <tr key={att.id}>
                              <td className="px-3 py-2 tabular-nums">{att.attemptNumber}</td>
                              <td className="px-3 py-2">{att.testTitle}</td>
                              <td className="px-3 py-2 text-xs">
                                <span
                                  className={`inline-block px-2 py-0.5 font-semibold ${
                                    att.status === 'SUBMITTED' ? 'bg-success/15 text-success' : 'bg-warning/20 text-main'
                                  }`}
                                >
                                  {att.status}
                                </span>
                              </td>
                              <td className="px-3 py-2 tabular-nums">{att.score} / {att.maxScore}</td>
                              <td className="px-3 py-2 tabular-nums">
                                {att.accuracy != null ? `${att.accuracy}%` : '—'}
                              </td>
                              <td className={`px-3 py-2 tabular-nums ${tone(att.deltaVsPrev)}`}>
                                {fmtPts(att.deltaVsPrev)}
                              </td>
                              <td className="px-3 py-2 text-xs text-soft">{fmtDate(att.submittedAt)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </section>

                <StudentGrowthView
                  mode="admin"
                  userId={selectedUserId}
                  exams={exams}
                  fetchGrowth={fetchGrowth}
                  hideDiagnostic
                  hideAttemptLog
                />
              </>
            )}
          </div>
        </div>
      )}
    </div>
  )
}