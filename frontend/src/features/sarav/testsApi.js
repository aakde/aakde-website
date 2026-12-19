import { tests as local } from './data/tests'

const API_BASE = (import.meta.env.VITE_API_URL ?? '').replace(/\/$/, '')
const KEY = 'aakde.attempts.v1'

export async function getTests() {
  return local
}

export async function getTest(id) {
  try {
    const res = await fetch(`${API_BASE}/api/tests/${encodeURIComponent(id)}`, {
      credentials: 'include',
    })
    if (res.ok) {
      const data = await res.json()
      const testId = String(data?.id ?? data?.slug ?? '')
      if (
        data?.questions?.length ||
        data?.hasBlueprint ||
        data?.blueprintSummary ||
        data?.access === 'PAID' ||
        /-full-/.test(testId) ||
        /-paper-/.test(testId)
      ) {
        return {
          ...data,
          id: data?.id ?? data?.slug ?? id,
          paperId: data?.paperId ?? null,
          paperSlug: data?.paperSlug ?? null,
          paperName: data?.paperName ?? null,
        }
      }
    }
  } catch {
    // Fall back to local fixture if backend is unreachable
  }
  return local.find((t) => t.id === id) ?? null
}

export async function startTest(id) {
  const res = await fetch(`${API_BASE}/api/tests/${encodeURIComponent(id)}/start`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    const err = new Error(data?.error || 'Failed to start test')
    err.status = res.status
    err.payload = data
    throw err
  }
  return data
}

export async function submitAttempt(attemptId, responses) {
  const res = await fetch(`${API_BASE}/api/attempts/${encodeURIComponent(attemptId)}/submit`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ responses }),
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    const err = new Error(data?.error || 'Failed to submit attempt')
    err.status = res.status
    err.payload = data
    throw err
  }
  return data
}

export async function getAttempts() {
  try {
    return JSON.parse(localStorage.getItem(KEY)) ?? []
  } catch {
    return []
  }
}

export async function saveAttempt(attempt) {
  const all = await getAttempts()
  localStorage.setItem(KEY, JSON.stringify([...all, attempt]))
  return attempt
}

export async function getMyAttempts() {
  try {
    const res = await fetch(`${API_BASE}/api/attempts/me`, {
      credentials: 'include',
    })
    if (res.ok) {
      const data = await res.json()
      if (Array.isArray(data?.attempts)) {
        return data.attempts
      }
    }
  } catch {
    // Fallback below if backend is unreachable
  }

  const localHistory = await getAttempts()
  return localHistory.map((item, idx) => ({
    id: item.attemptId ?? `local-${idx}`,
    testId: item.testId,
    testSlug: item.testId,
    testTitle: item.testId,
    examSlug: item.examSlug ?? 'iss',
    examName: item.examName ?? 'ISS',
    paperId: item.paperId ?? null,
    paperSlug: item.paperSlug ?? null,
    paperName: item.paperName ?? null,
    status: 'SUBMITTED',
    score: Number(item.score ?? 0),
    maxScore: Number(item.maxScore ?? 0),
    correctCount: item.correctCount ?? 0,
    wrongCount: item.wrongCount ?? 0,
    skippedCount: item.skippedCount ?? 0,
    startedAt: item.date ?? null,
    submittedAt: item.date ?? null,
  }))
}
export async function submitNps(attemptId, { score, comment }) {
  const res = await fetch(`${API_BASE}/api/attempts/${encodeURIComponent(attemptId)}/nps`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ score, comment }),
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    const err = new Error(data?.error || 'Failed to send feedback')
    err.status = res.status
    err.payload = data
    throw err
  }
  return data
}