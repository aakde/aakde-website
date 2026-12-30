import { Router } from 'express'
import { db } from '../db.js'
import { requireAuth } from '../middleware/auth.js'
import { computeStudentGrowth } from '../services/studentGrowth.js'

const router = Router()
const P = db.orm.public

const STAFF_ROLES = new Set(['ADMIN', 'SUPER_ADMIN', 'STAFF'])

function getRole(req) {
  return String(req.user?.role ?? '').toUpperCase()
}

function requireStaff(req, res, next) {
  if (!STAFF_ROLES.has(getRole(req))) {
    return res.status(403).json({ error: 'Staff or admin access required' })
  }
  return next()
}

function normalizeDays(raw) {
  if (raw === 'all') return 'all'
  const parsed = Number(raw)
  if (!Number.isFinite(parsed) || parsed <= 0) return 90
  return Math.min(Math.floor(parsed), 3650)
}

// GET /api/me/growth -> JWT-scoped student self-growth
router.get('/me/growth', requireAuth, async (req, res) => {
  try {
    const data = await computeStudentGrowth({
      userId: req.user.id,
      examId: req.query.examId || null,
      examSlug: req.query.examSlug || null,
      days: normalizeDays(req.query.days),
      viewerRole: 'student',
    })
    return res.json(data)
  } catch (err) {
    console.error('GET /api/me/growth error:', err)
    return res.status(500).json({ error: 'Failed to compute student growth' })
  }
})

// GET /api/admin/students/:userId/growth -> Staff/Admin-gated student growth + audit log
router.get('/admin/students/:userId/growth', requireAuth, requireStaff, async (req, res) => {
  try {
    const { userId } = req.params
    const days = normalizeDays(req.query.days)
    const role = getRole(req)
    const viewerRole = role === 'STAFF' ? 'staff' : 'admin'

    const data = await computeStudentGrowth({
      userId,
      examId: req.query.examId || null,
      examSlug: req.query.examSlug || null,
      days,
      viewerRole,
    })

    console.info(`[AUDIT] ${viewerRole.toUpperCase()}_VIEW_STUDENT_GROWTH`, {
      actorId: req.user.id,
      actorRole: role,
      targetUserId: userId,
      examSlug: req.query.examSlug || null,
      days,
    })

    return res.json(data)
  } catch (err) {
    console.error('GET /api/admin/students/:userId/growth error:', err)
    return res.status(500).json({ error: 'Failed to compute student growth' })
  }
})

// GET /api/admin/students -> Deduplicated student directory + topic-wise & attempt growth
router.get('/admin/students', requireAuth, requireStaff, async (req, res) => {
  try {
    const days = normalizeDays(req.query.days)
    const examSlug = req.query.examSlug || null

    const [users, attempts, tests, exams] = await Promise.all([
      P.User.all(),
      P.Attempt.all(),
      P.Test.all(),
      P.Exam.all(),
    ])

    const testById = new Map(tests.map((t) => [t.id, t]))
    const examById = new Map(exams.map((e) => [e.id, e]))

    const attemptsByUser = new Map()
    for (const a of attempts) {
      const list = attemptsByUser.get(a.userId) ?? []
      list.push(a)
      attemptsByUser.set(a.userId, list)
    }

    // Deduplicate users by id and normalized email, excluding staff/admin accounts
    const dedupedUsers = new Map()
    for (const u of users) {
      const role = String(u.role ?? '').toUpperCase()
      if (STAFF_ROLES.has(role)) continue
      const key = u.id || String(u.email ?? '').trim().toLowerCase()
      if (!key || dedupedUsers.has(key)) continue
      dedupedUsers.set(key, u)
    }

    const baseStudents = Array.from(dedupedUsers.values())
      .map((u) => {
        const userAttempts = attemptsByUser.get(u.id) ?? []
        return {
          id: u.id,
          name: u.name,
          email: u.email,
          attemptCount: userAttempts.length,
          userAttempts,
        }
      })
      .sort((a, b) => b.attemptCount - a.attemptCount)

    const students = []
    const batchSize = 5

    for (let i = 0; i < baseStudents.length; i += batchSize) {
      const batch = baseStudents.slice(i, i + batchSize)
      const enriched = await Promise.all(
        batch.map(async (stu) => {
          const sortedAttempts = [...stu.userAttempts].sort(
            (a, b) =>
              Date.parse(a.submittedAt || a.startedAt || 0) -
              Date.parse(b.submittedAt || b.startedAt || 0)
          )

          const attemptHistory = sortedAttempts.map((att, idx) => {
            const prev = idx > 0 ? sortedAttempts[idx - 1] : null
            const max = Number(att.maxScore) || 0
            const pct = max > 0 ? (Number(att.score ?? 0) / max) * 100 : null
            const prevPct =
              prev && Number(prev.maxScore) > 0
                ? (Number(prev.score ?? 0) / Number(prev.maxScore)) * 100
                : null
            const test = testById.get(att.testId)
            const exam = test ? examById.get(test.examId) : null

            return {
              id: att.id,
              attemptNumber: idx + 1,
              testTitle: test?.title ?? 'Practice Test',
              examName: exam?.name ?? (exam?.slug ? exam.slug.toUpperCase() : 'General'),
              status: att.status,
              score: Number(att.score ?? 0),
              maxScore: max,
              accuracy: pct !== null ? Number(pct.toFixed(1)) : null,
              deltaVsPrev:
                pct !== null && prevPct !== null ? Number((pct - prevPct).toFixed(1)) : null,
              submittedAt: att.submittedAt ?? att.startedAt ?? null,
            }
          })

          if (stu.attemptCount === 0) {
            return {
              id: stu.id,
              name: stu.name,
              email: stu.email,
              attemptCount: 0,
              overallGrowth: null,
              topicGrowth: [],
              attemptHistory: [],
            }
          }

          const scored = attemptHistory.filter((a) => a.accuracy != null)
          return {
            id: stu.id,
            name: stu.name,
            email: stu.email,
            attemptCount: stu.attemptCount,
            overallGrowth:
              scored.length >= 2
                ? Number((scored[scored.length - 1].accuracy - scored[0].accuracy).toFixed(1))
                : null,
            topicGrowth: [],
            attemptHistory,
          }
        })
      )
      students.push(...enriched)
    }

    return res.json({ filters: { days, examSlug }, students })
  } catch (err) {
    console.error('GET /api/admin/students error:', err)
    return res.status(500).json({ error: 'Failed to load students' })
  }
})

function npsStats(rows) {
  const total = rows.length
  const promoters = rows.filter((r) => r.score >= 9).length
  const detractors = rows.filter((r) => r.score <= 6).length
  const passives = total - promoters - detractors
  const nps = total > 0 ? Math.round(((promoters - detractors) / total) * 100) : null
  return { total, promoters, passives, detractors, nps }
}

// GET /api/admin/nps?days=90|all -> overall NPS, score distribution, per-test, monthly trend, recent comments
router.get('/admin/nps', requireAuth, requireStaff, async (req, res) => {
  try {
    const days = normalizeDays(req.query.days)
    const cutoffMs = days === 'all' ? null : Date.now() - days * 24 * 60 * 60 * 1000

    const [allResponses, users, tests] = await Promise.all([
      P.NpsResponse.all(),
      P.User.all(),
      P.Test.all(),
    ])
    const userById = new Map(users.map((u) => [u.id, u]))
    const testById = new Map(tests.map((t) => [t.id, t]))

    const rows = allResponses
      .map((r) => ({ ...r, tsMs: Date.parse(r.createdAt) || 0 }))
      .filter((r) => (cutoffMs ? r.tsMs >= cutoffMs : true))

    // score distribution 0..10
    const distribution = Array.from({ length: 11 }, (_, score) => ({
      score,
      count: rows.filter((r) => r.score === score).length,
    }))

    // per test
    const byTestMap = new Map()
    for (const r of rows) {
      const list = byTestMap.get(r.testId) ?? []
      list.push(r)
      byTestMap.set(r.testId, list)
    }
    const byTest = [...byTestMap.entries()]
      .map(([testId, list]) => ({
        testId,
        testTitle: testById.get(testId)?.title ?? 'Unknown test',
        ...npsStats(list),
      }))
      .sort((a, b) => b.total - a.total)

    // monthly trend
    const byMonthMap = new Map()
    for (const r of rows) {
      const month = new Date(r.tsMs).toISOString().slice(0, 7)
      const list = byMonthMap.get(month) ?? []
      list.push(r)
      byMonthMap.set(month, list)
    }
    const trend = [...byMonthMap.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([month, list]) => ({ month, ...npsStats(list) }))

    // recent comments
    const comments = rows
      .filter((r) => r.comment)
      .sort((a, b) => b.tsMs - a.tsMs)
      .slice(0, 30)
      .map((r) => ({
        id: r.id,
        score: r.score,
        comment: r.comment,
        createdAt: r.createdAt,
        studentName: userById.get(r.userId)?.name ?? 'Student',
        testTitle: testById.get(r.testId)?.title ?? 'Unknown test',
      }))

    return res.json({
      filters: { days },
      summary: npsStats(rows),
      distribution,
      byTest,
      trend,
      comments,
    })
  } catch (err) {
    console.error('GET /api/admin/nps error:', err)
    return res.status(500).json({ error: 'Failed to load NPS' })
  }
})

export default router