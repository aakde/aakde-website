import { useCallback, useEffect, useState } from 'react'
import { api } from '../../lib/api'
import { DASH } from '../../components/ui'
import StudentGrowthView from '../../components/StudentGrowthView'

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
      api('/admin/students').catch((err) => {
        throw err
      }),
      api('/sarav/exams').catch(() => ({ exams: [] })),
    ])
      .then(([stuRes, examRes]) => {
        if (!live) return
        const list = stuRes?.students ?? stuRes ?? []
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
        <StudentGrowthView
          mode="admin"
          userId={selectedUserId}
          students={students}
          onSelectStudent={setSelectedUserId}
          exams={exams}
          fetchGrowth={fetchGrowth}
        />
      )}
    </div>
  )
}