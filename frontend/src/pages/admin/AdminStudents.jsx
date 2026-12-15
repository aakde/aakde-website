import { useCallback, useEffect, useMemo, useState } from 'react'
import { api } from '../../lib/api'
import { DASH } from '../../components/ui'
import StudentGrowthView from '../../components/StudentGrowthView'

function fmtDelta(val) {
  if (val === null || val === undefined || Number.isNaN(Number(val))) return '—'
  const n = Number(val)
  return `${n > 0 ? '+' : ''}${n.toFixed(1)}%`
}

function dedupeStudents(list = []) {
  const seen = new Map()
  for (const s of list) {
    const key = s?.id || String(s?.email ?? '').trim().toLowerCase()
    if (!key || seen.has(key)) continue
    seen.set(key, s)
  }
  return Array.from(seen.values())
}

export default function AdminStudents() {
  const [students, setStudents] = useState([])
  const [selectedUserId, setSelectedUserId] = useState('')
  const [exams, setExams] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let live = true
    setLoading(true)
    setError('')

    Promise.all([
      api('/admin/students'),
      api('/sarav/exams').catch(() => ({ exams: [] })),
    ])
      .then(([stuRes, examRes]) => {
        if (!live) return
        const list = dedupeStudents(stuRes?.students ?? stuRes ?? [])
        setStudents(list)
        if (list.length > 0) {
          setSelectedUserId((prev) => prev || list[0].id)
        }
        setExams(examRes?.exams ?? examRes ?? [])
      })
      .catch((err) => {
        if (!live) return
        setError(err?.message || 'Failed to load students')
      })
      .finally(() => {
        if (live) setLoading(false)
      })

    return () => {
      live = false
    }
  }, [])

  const selectedStudent = useMemo(
    () => students.find((s) => s.id === selectedUserId) ?? null,
    [students, selectedUserId]
  )

  const fetchGrowth = useCallback((url) => {
    const path = url.startsWith('/api') ? url.slice(4) : url
    return api(path)
  }, [])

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
        <p className="border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>
      )}

      {loading ? (
        <p className="text-sm text-soft">Loading students…</p>
      ) : (
        <>
          <div className={`overflow-x-auto border ${DASH}`}>
            <table className="w-full border-collapse text-left text-sm">
              <thead className={`border-b ${DASH} bg-paper/70 text-xs uppercase tracking-[0.12em] text-soft`}>
                <tr>
                  <th className="px-4 py-3 font-semibold">Student</th>
                  <th className="px-4 py-3 font-semibold">Attempts</th>
                  <th className="px-4 py-3 font-semibold">Overall Growth</th>
                  <th className="px-4 py-3 font-semibold">Topic-wise Growth</th>
                </tr>
              </thead>
              <tbody className={`divide-y ${DASH}`}>
                {students.map((stu) => {
                  const isSelected = stu.id === selectedUserId
                  const topics = Array.isArray(stu.topicGrowth) ? stu.topicGrowth : []
                  return (
                    <tr
                      key={stu.id}
                      onClick={() => setSelectedUserId(stu.id)}
                      className={`cursor-pointer transition-colors ${
                        isSelected ? 'bg-primary/10' : 'hover:bg-main/5'
                      }`}
                    >
                      <td className="px-4 py-3 align-top">
                        <p className="font-semibold text-main">{stu.name || 'Unnamed Student'}</p>
                        {stu.email && <p className="text-xs text-soft">{stu.email}</p>}
                      </td>
                      <td className="px-4 py-3 align-top font-medium tabular-nums">
                        {stu.attemptCount ?? 0}
                      </td>
                      <td className="px-4 py-3 align-top font-semibold tabular-nums">
                        {fmtDelta(stu.overallGrowth)}
                      </td>
                      <td className="px-4 py-3 align-top">
                        {topics.length === 0 ? (
                          <span className="text-xs text-soft">No topic data yet</span>
                        ) : (
                          <div className="flex flex-wrap gap-1.5">
                            {topics.map((t) => (
                              <span
                                key={t.topic}
                                className={`inline-flex items-center gap-1.5 rounded border ${DASH} px-2 py-0.5 text-xs`}
                              >
                                <span className="font-medium text-main">{t.topic}</span>
                                <span className="tabular-nums text-soft">
                                  {t.delta != null ? fmtDelta(t.delta) : t.accuracy != null ? `${t.accuracy}%` : '—'}
                                </span>
                              </span>
                            ))}
                          </div>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>

          {selectedStudent && (
            <section className={`space-y-5 border ${DASH} p-5`}>
              <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-line pb-3">
                <div>
                  <h2 className="text-lg font-semibold text-main">{selectedStudent.name || 'Student'}</h2>
                  {selectedStudent.email && <p className="text-xs text-soft">{selectedStudent.email}</p>}
                </div>
                <span className="text-xs text-soft tabular-nums">
                  {selectedStudent.attemptHistory?.length ?? 0} attempts
                </span>
              </div>

              <div>
                <h3 className="mb-2 text-xs font-semibold uppercase tracking-[0.15em] text-soft">
                  Attempt-by-attempt growth
                </h3>
                {(selectedStudent.attemptHistory?.length ?? 0) === 0 ? (
                  <p className="text-sm text-soft">No submitted attempts recorded yet.</p>
                ) : (
                  <div className={`overflow-x-auto border ${DASH}`}>
                    <table className="w-full border-collapse text-left text-sm">
                      <thead className={`border-b ${DASH} bg-paper/70 text-xs uppercase tracking-[0.12em] text-soft`}>
                        <tr>
                          <th className="px-3 py-2">#</th>
                          <th className="px-3 py-2">Test</th>
                          <th className="px-3 py-2">Score</th>
                          <th className="px-3 py-2">Accuracy</th>
                          <th className="px-3 py-2">Delta vs Prev</th>
                          <th className="px-3 py-2">Submitted</th>
                        </tr>
                      </thead>
                      <tbody className={`divide-y ${DASH}`}>
                        {selectedStudent.attemptHistory.map((att) => (
                          <tr key={att.id}>
                            <td className="px-3 py-2 tabular-nums">{att.attemptNumber}</td>
                            <td className="px-3 py-2">{att.testTitle}</td>
                            <td className="px-3 py-2 tabular-nums">
                              {att.score} / {att.maxScore}
                            </td>
                            <td className="px-3 py-2 tabular-nums">
                              {att.accuracy != null ? `${att.accuracy}%` : '—'}
                            </td>
                            <td className="px-3 py-2 tabular-nums">{fmtDelta(att.deltaVsPrev)}</td>
                            <td className="px-3 py-2 text-xs text-soft">
                              {att.submittedAt ? new Date(att.submittedAt).toLocaleDateString() : '—'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              <div className="[&_.diagnostic-header]:hidden [&>div>p:first-child]:hidden">
                <StudentGrowthView
                  mode="admin"
                  userId={selectedUserId}
                  students={students}
                  onSelectStudent={setSelectedUserId}
                  exams={exams}
                  fetchGrowth={fetchGrowth}
                  hideDiagnostic
                />
              </div>
            </section>
          )}
        </>
      )}
    </div>
  )
}