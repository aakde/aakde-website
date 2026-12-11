import { db } from '../db.js'

const P = db.orm.public

function round3(value) {
  return Number(Number(value ?? 0).toFixed(3))
}

function parseDays(days) {
  if (days === 'all') return null
  const n = Number(days)
  if (!Number.isFinite(n) || n <= 0) return 90
  return Math.min(Math.floor(n), 3650)
}

function toPct(score, maxScore) {
  const s = Number(score ?? 0)
  const m = Number(maxScore ?? 0)
  if (m <= 0) return 0
  return Number(((s / m) * 100).toFixed(2))
}

function normalizeSelectedIds(raw) {
  if (Array.isArray(raw)) return raw
  if (typeof raw === 'string' && raw.trim().startsWith('[')) {
    try {
      const parsed = JSON.parse(raw)
      return Array.isArray(parsed) ? parsed : []
    } catch {
      return []
    }
  }
  return []
}

function extractTopic(item, question) {
  const snap = item?.snapshot ?? {}
  const label =
    snap.topicName ||
    snap.topic ||
    question?.topicName ||
    question?.topic ||
    question?.topicSlug ||
    'General'
  const clean = String(label).trim() || 'General'
  return { key: clean.toLowerCase(), label: clean }
}

/**
 * Shared growth computation for both Student (/api/me/growth)
 * and Admin (/api/admin/students/:userId/growth).
 */
export async function computeStudentGrowth({
  userId,
  examId = null,
  examSlug = null,
  days = 90,
  viewerRole = 'student',
}) {
  const windowDays = parseDays(days)
  const cutoffMs = windowDays ? Date.now() - windowDays * 24 * 60 * 60 * 1000 : null

  const [allTests, allExams, userAttempts] = await Promise.all([
    P.Test.all(),
    P.Exam.all(),
    P.Attempt.where({ userId }).all(),
  ])

  const testById = new Map(allTests.map((t) => [t.id, t]))
  const examById = new Map(allExams.map((e) => [e.id, e]))

  const submitted = userAttempts
    .filter((att) => att.status === 'SUBMITTED')
    .map((att) => {
      const test = testById.get(att.testId)
      const exam = test ? examById.get(test.examId) : null
      const tsRaw = att.submittedAt ?? att.startedAt
      const tsMs = tsRaw ? new Date(tsRaw).getTime() : 0
      return {
        attempt: att,
        test,
        exam,
        tsMs: Number.isNaN(tsMs) ? 0 : tsMs,
      }
    })
    .filter(({ exam }) => {
      if (examId && exam?.id !== examId) return false
      if (examSlug && exam?.slug !== examSlug) return false
      return true
    })
    .filter(({ tsMs }) => (cutoffMs ? tsMs >= cutoffMs : true))
    .sort((a, b) => a.tsMs - b.tsMs)

  let firstPct = null
  let prevPct = null
  const rollingWindow = []

  const timeline = submitted.map(({ attempt, test, exam }) => {
    const score = round3(attempt.score ?? 0)
    const maxScore = round3(attempt.maxScore ?? 0)
    const scorePct = toPct(score, maxScore)

    if (firstPct === null) firstPct = scorePct
    const deltaVsPrevPct =
      prevPct === null ? null : Number((scorePct - prevPct).toFixed(2))
    const deltaVsFirstPct = Number((scorePct - firstPct).toFixed(2))

    rollingWindow.push(scorePct)
    if (rollingWindow.length > 3) rollingWindow.shift()
    const rolling3AvgPct = Number(
      (rollingWindow.reduce((sum, v) => sum + v, 0) / rollingWindow.length).toFixed(2)
    )

    prevPct = scorePct

    const attemptedQ =
      Number(attempt.correctCount ?? 0) + Number(attempt.wrongCount ?? 0)
    const accuracyPct =
      attemptedQ > 0
        ? Number(((Number(attempt.correctCount ?? 0) / attemptedQ) * 100).toFixed(2))
        : 0

    return {
      attemptId: attempt.id,
      testId: attempt.testId,
      testSlug: test?.slug ?? null,
      testTitle: test?.title ?? 'Practice Test',
      examId: exam?.id ?? null,
      examSlug: exam?.slug ?? null,
      examName: exam?.name ?? (exam?.slug ? exam.slug.toUpperCase() : 'General'),
      submittedAt: attempt.submittedAt ?? null,
      score,
      maxScore,
      scorePct,
      accuracyPct,
      deltaVsPrevPct,
      deltaVsFirstPct,
      rolling3AvgPct,
      correctCount: Number(attempt.correctCount ?? 0),
      wrongCount: Number(attempt.wrongCount ?? 0),
      skippedCount: Number(attempt.skippedCount ?? 0),
    }
  })

  // Fetch AttemptItem rows for filtered attempts, then only hydrate needed Question rows
  const attemptItemsNested = await Promise.all(
    submitted.map(({ attempt }) => P.AttemptItem.where({ attemptId: attempt.id }).all())
  )

  const neededQuestionIds = new Set()
  for (const items of attemptItemsNested) {
    for (const item of items) {
      if (item.questionId) neededQuestionIds.add(item.questionId)
    }
  }

  const questionById = new Map()
  if (neededQuestionIds.size > 0) {
    const questions = await Promise.all(
      [...neededQuestionIds].map((id) => P.Question.where({ id }).first())
    )
    for (const q of questions) {
      if (q) questionById.set(q.id, q)
    }
  }

  const topicMap = new Map()
  for (const items of attemptItemsNested) {
    for (const item of items) {
      const q = questionById.get(item.questionId)
      const { key, label } = extractTopic(item, q)
      const current = topicMap.get(key) ?? {
        topicId: key,
        topicLabel: label,
        attempted: 0,
        correct: 0,
        wrong: 0,
        skipped: 0,
      }

      const selectedIds = normalizeSelectedIds(item.selectedOptionIds)
      const hasNumeric =
        item.numericAnswer !== null && item.numericAnswer !== undefined

      if (item.isCorrect) {
        current.attempted += 1
        current.correct += 1
      } else if (selectedIds.length > 0 || hasNumeric) {
        current.attempted += 1
        current.wrong += 1
      } else {
        current.skipped += 1
      }

      topicMap.set(key, current)
    }
  }

  const topics = [...topicMap.values()]
    .map((t) => ({
      ...t,
      accuracyPct:
        t.attempted > 0 ? Number(((t.correct / t.attempted) * 100).toFixed(2)) : null,
    }))
    .sort((a, b) => {
      if (a.accuracyPct === null && b.accuracyPct === null) return b.attempted - a.attempted
      if (a.accuracyPct === null) return 1
      if (b.accuracyPct === null) return -1
      return a.accuracyPct - b.accuracyPct || b.attempted - a.attempted
    })

  const count = timeline.length
  const latest = count > 0 ? timeline[count - 1] : null
  const totalScore = timeline.reduce((s, r) => s + r.score, 0)
  const totalMax = timeline.reduce((s, r) => s + r.maxScore, 0)
  const overallPct = toPct(totalScore, totalMax)

  const activeDays = new Set(
    timeline
      .map((r) => (r.submittedAt ? new Date(r.submittedAt).toISOString().slice(0, 10) : null))
      .filter(Boolean)
  ).size

  const totalTopicAttempted = topics.reduce((s, t) => s + t.attempted, 0)
  const totalTopicCorrect = topics.reduce((s, t) => s + t.correct, 0)
  const topicMasteryPct =
    totalTopicAttempted > 0
      ? Number(((totalTopicCorrect / totalTopicAttempted) * 100).toFixed(2))
      : null

  const payload = {
    userId,
    filters: {
      examId: examId ?? null,
      examSlug: examSlug ?? null,
      days: windowDays ?? 'all',
    },
    summary: {
      totalAttempts: count,
      submittedCount: count,
      overallPct,
      latestScorePct: latest ? latest.scorePct : null,
      deltaVsPreviousPct: latest ? latest.deltaVsPrevPct : null,
      deltaVsBaselinePct: count >= 2 ? latest.deltaVsFirstPct : null,
      topicMasteryPct,
      activeDays,
    },
    timeline,
    topics,
  }

  if (viewerRole === 'admin') {
    payload.adminMeta = {
      inspectedAt: new Date().toISOString(),
    }
  }

  return payload
}