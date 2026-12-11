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

// GET /api/admin/students -> Student directory for the admin growth selector
router.get('/admin/students', requireAuth, requireAdmin, async (req, res) => {
  try {
    const [users, attempts] = await Promise.all([
      P.User.all(),
      P.Attempt.all(),
    ])

    const countsByUser = new Map()
    for (const a of attempts) {
      countsByUser.set(a.userId, (countsByUser.get(a.userId) ?? 0) + 1)
    }

    const students = users
      .filter((u) => {
        const role = String(u.role ?? '').toUpperCase()
        return role !== 'ADMIN' && role !== 'SUPER_ADMIN'
      })
      .map((u) => ({
        id: u.id,
        name: u.name,
        email: u.email,
        attemptCount: countsByUser.get(u.id) ?? 0,
      }))
      .sort((a, b) => b.attemptCount - a.attemptCount)

    return res.json({ students })
  } catch (err) {
    console.error('GET /api/admin/students error:', err)
    return res.status(500).json({ error: 'Failed to load students' })
  }
})

export default router