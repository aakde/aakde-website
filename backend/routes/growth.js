import { Router } from 'express'
import { db } from '../db.js'
import { requireAuth } from '../middleware/auth.js'
import { computeStudentGrowth } from '../services/studentGrowth.js'

const router = Router()
const P = db.orm.public

function requireAdmin(req, res, next) {
  const role = String(req.user?.role ?? '').toUpperCase()
  if (role !== 'ADMIN' && role !== 'SUPER_ADMIN') {
    return res.status(403).json({ error: 'Admin access required' })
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

// GET /api/admin/students/:userId/growth -> Admin-gated student growth + audit log
router.get('/admin/students/:userId/growth', requireAuth, requireAdmin, async (req, res) => {
  try {
    const { userId } = req.params
    const days = normalizeDays(req.query.days)
    const data = await computeStudentGrowth({
      userId,
      examId: req.query.examId || null,
      examSlug: req.query.examSlug || null,
      days,
      viewerRole: 'admin',
    })

    console.info('[AUDIT] ADMIN_VIEW_STUDENT_GROWTH', {
      adminId: req.user.id,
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


// GET /api/admin/students -> Student directory + topic-wise growth summary for table view
// GET /api/admin/students -> Deduplicated student directory + topic-wise & attempt growth
router.get('/admin/students', requireAuth, requireAdmin, async (req, res) => {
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

    // Deduplicate users by id and normalized email
    const dedupedUsers = new Map()
    for (const u of users) {
      const role = String(u.role ?? '').toUpperCase()
      if (role === 'ADMIN' || role === 'SUPER_ADMIN') continue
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
            (a, b) => Date.parse(a.submittedAt || a.startedAt || 0) - Date.parse(b.submittedAt || b.startedAt || 0)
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

          try {
            const growth = await computeStudentGrowth({
              userId: stu.id,
              examSlug,
              days,
              viewerRole: 'admin',
            })

            const rawTopics =
              growth?.byTopic ??
              growth?.topics ??
              growth?.sections ??
              growth?.topicBreakdown ??
              []

            // Deduplicate topics by normalized name
            const topicMap = new Map()
            const entries = Array.isArray(rawTopics)
              ? rawTopics.map((t) => [t.topic ?? t.section ?? t.label ?? t.name ?? 'General', t])
              : Object.entries(rawTopics)

            for (const [rawName, t] of entries) {
              const name = String(rawName || 'General').trim()
              const key = name.toLowerCase()
              if (!topicMap.has(key)) {
                topicMap.set(key, {
                  topic: name,
                  attempted: Number(t?.attempted ?? t?.total ?? 0),
                  correct: Number(t?.correct ?? 0),
                  accuracy: t?.accuracy ?? t?.currentAccuracy ?? null,
                  delta: t?.delta ?? t?.growth ?? t?.improvement ?? null,
                })
              }
            }

            return {
              id: stu.id,
              name: stu.name,
              email: stu.email,
              attemptCount: stu.attemptCount,
              overallGrowth:
                growth?.overallDelta ??
                growth?.growthDelta ??
                growth?.summary?.delta ??
                (attemptHistory.length >= 2
                  ? attemptHistory[attemptHistory.length - 1].accuracy - attemptHistory[0].accuracy
                  : null),
              topicGrowth: Array.from(topicMap.values()),
              attemptHistory,
            }
          } catch (err) {
            console.warn('Growth summary failed for student', stu.id, err?.message)
            return {
              id: stu.id,
              name: stu.name,
              email: stu.email,
              attemptCount: stu.attemptCount,
              overallGrowth: null,
              topicGrowth: [],
              attemptHistory,
            }
          }
        })
      )
      students.push(...enriched)
    }

    return res.json({ students })
  } catch (err) {
    console.error('GET /api/admin/students error:', err)
    return res.status(500).json({ error: 'Failed to load students' })
  }
})

export default router