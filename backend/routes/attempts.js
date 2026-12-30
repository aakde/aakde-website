import { Router } from 'express'
import { db } from '../db.js'
import { requireAuth } from '../middleware/auth.js'
import { utcText } from '../lib/time.js'
import { randomUUID } from 'node:crypto'

const router = Router()
const P = db.orm.public
const NPS_COMMENT_MAX = 1000
const SUBMIT_GRACE_MS = 60 * 1000

function setsEqual(a = [], b = []) {
  if (a.length !== b.length) return false
  const setA = new Set(a)
  const setB = new Set(b)
  if (setA.size !== setB.size) return false
  for (const val of setA) {
    if (!setB.has(val)) return false
  }
  return true
}

function round3(value) {
  return Number(Number(value).toFixed(3))
}

function parseTimestampMs(value) {
  if (!value) return NaN
  if (value instanceof Date) return value.getTime()
  const raw = String(value).trim()
  if (!raw) return NaN
  const normalized = raw.includes(' ') ? raw.replace(' ', 'T') : raw
  const hasZone = /(Z|[+-]\d{2}(:?\d{2})?)$/i.test(normalized.slice(10))
  return Date.parse(hasZone ? normalized : `${normalized}Z`)
}

function toUtcTimestampString(dateObj = new Date()) {
  if (typeof utcText === 'function') {
    const formatted = utcText(dateObj)
    if (typeof formatted === 'string' && formatted.trim().length > 0) {
      return formatted
    }
  }
  return dateObj.toISOString()
}

// POST /api/attempts/:attemptId/submit -> grade and finalize an attempt
// Expects body: { responses: { [questionId]: string | string[] | number } }
router.post('/attempts/:attemptId/submit', requireAuth, async (req, res) => {
  try {
    const userId = req.user.id
    const { attemptId } = req.params
    const rawResponses = req.body?.responses
    const responses =
      rawResponses && typeof rawResponses === 'object' && !Array.isArray(rawResponses)
        ? rawResponses
        : {}

    const attempt = await P.Attempt.where({ id: attemptId }).first()
    if (!attempt) {
      return res.status(404).json({ error: 'Attempt not found' })
    }
    if (attempt.userId !== userId) {
      return res.status(403).json({ error: 'You do not have access to this attempt' })
    }
    if (attempt.status !== 'IN_PROGRESS') {
      return res.status(409).json({
        error: 'ATTEMPT_ALREADY_FINALIZED',
        status: attempt.status,
        score: round3(attempt.score ?? 0),
        maxScore: round3(attempt.maxScore ?? 0),
      })
    }

    const expiresMs = parseTimestampMs(attempt.expiresAt)
    if (!Number.isNaN(expiresMs) && Date.now() > expiresMs + SUBMIT_GRACE_MS) {
      await P.Attempt.where({ id: attemptId }).update({
        status: 'EXPIRED',
      })
      return res.status(410).json({
        error: 'ATTEMPT_EXPIRED',
        status: 'EXPIRED',
        expiresAt: attempt.expiresAt,
      })
    }

    const [items, allTopics] = await Promise.all([
      P.AttemptItem.where({ attemptId }).orderBy((item) => item.position.asc()).all(),
      P.Topic.all(),
    ])
    const topicById = new Map(allTopics.map((t) => [t.id, t]))

    let score = 0
    let maxScore = 0
    let correctCount = 0
    let wrongCount = 0
    let skippedCount = 0
    const gradedItems = []

    for (const item of items) {
      const marks = Number(item.marks ?? 1)
      const negativeMarks = Number(item.negativeMarks ?? 0)
      maxScore += marks

      const snap = item.snapshot ?? {}
      const rawAns = responses[item.questionId]

      let selectedIds = []
      let numericValue = null
      let isAttempted = false
      let isCorrect = false
      let marksAwarded = 0
      let correctOptionIds = []

      if (snap.type === 'NUMERICAL') {
        const trimmed = rawAns === undefined || rawAns === null ? '' : String(rawAns).trim()
        if (trimmed !== '' && !Number.isNaN(Number(trimmed))) {
          isAttempted = true
          numericValue = Number(trimmed)
          const target = Number(snap.numericAnswer)
          const tolerance = Number(snap.numericTolerance ?? 0)
          isCorrect = !Number.isNaN(target) && Math.abs(numericValue - target) <= tolerance
        }
      } else {
        selectedIds = Array.isArray(rawAns)
          ? [...new Set(rawAns.map(String).filter(Boolean))]
          : rawAns !== undefined && rawAns !== null && String(rawAns).trim() !== ''
            ? [String(rawAns)]
            : []

        const snapOptions = Array.isArray(snap.options) ? snap.options : []
        correctOptionIds = snapOptions.filter((o) => o.isCorrect).map((o) => String(o.id))

        if (selectedIds.length > 0) {
          isAttempted = true
          isCorrect = setsEqual(selectedIds, correctOptionIds)
        }
      }

      if (!isAttempted) {
        skippedCount += 1
        marksAwarded = 0
      } else if (isCorrect) {
        correctCount += 1
        marksAwarded = marks
      } else {
        wrongCount += 1
        marksAwarded = -negativeMarks
      }

      const roundedMarks = round3(marksAwarded)
      score += marksAwarded

      await P.AttemptItem.where({ id: item.id }).update({
        selectedOptionIds: selectedIds,
        ...(numericValue !== null ? { numericAnswer: numericValue } : {}),
        isCorrect,
        marksAwarded: roundedMarks,
      })

      const topicId = snap.topicId ?? null
      const topic = topicId ? topicById.get(topicId) ?? null : null

      gradedItems.push({
        questionId: item.questionId,
        topicId,
        topicName: topic?.name ?? topicId,
        selectedOptionIds: selectedIds,
        numericAnswer: numericValue,
        correctOptionIds,
        isCorrect,
        marksAwarded: roundedMarks,
        explanation: snap.explanation ?? null,
      })
    }

    const cleanScore = round3(score)
    const cleanMaxScore = round3(maxScore)
    const submittedAt = toUtcTimestampString(new Date())

    await P.Attempt.where({ id: attemptId }).update({
      status: 'SUBMITTED',
      submittedAt,
      score: cleanScore,
      maxScore: cleanMaxScore,
      correctCount,
      wrongCount,
      skippedCount,
    })

    return res.json({
      attemptId,
      status: 'SUBMITTED',
      score: cleanScore,
      maxScore: cleanMaxScore,
      correctCount,
      wrongCount,
      skippedCount,
      items: gradedItems,
    })
  } catch (err) {
    console.error('POST /api/attempts/:attemptId/submit error:', err)
    return res.status(500).json({ error: 'Failed to submit attempt' })
  }
})

// GET /api/attempts/me -> list current user's attempts with test, paper & exam metadata
router.get('/attempts/me', requireAuth, async (req, res) => {
  try {
    const userId = req.user.id
    const attempts = await P.Attempt.where({ userId })
      .orderBy((a) => a.startedAt.desc())
      .all()

    const [allTests, allExams, allPapers] = await Promise.all([
      P.Test.all(),
      P.Exam.all(),
      P.Paper.all(),
    ])
    const testById = new Map(allTests.map((t) => [t.id, t]))
    const examById = new Map(allExams.map((e) => [e.id, e]))
    const paperById = new Map(allPapers.map((p) => [p.id, p]))

    const records = attempts.map((att) => {
      const test = testById.get(att.testId)
      const exam = test ? examById.get(test.examId) : null
      const paper = test?.paperId ? paperById.get(test.paperId) ?? null : null
      return {
        id: att.id,
        testId: att.testId,
        testSlug: test?.slug ?? null,
        testTitle: test?.title ?? 'Practice Test',
        examSlug: exam?.slug ?? null,
        examName: exam?.name ?? (exam?.slug ? exam.slug.toUpperCase() : 'General'),
        paperId: test?.paperId ?? null,
        paperSlug: paper?.slug ?? null,
        paperName: paper?.name ?? null,
        status: att.status,
        score: round3(att.score ?? 0),
        maxScore: round3(att.maxScore ?? 0),
        correctCount: Number(att.correctCount ?? 0),
        wrongCount: Number(att.wrongCount ?? 0),
        skippedCount: Number(att.skippedCount ?? 0),
        startedAt: att.startedAt ?? null,
        submittedAt: att.submittedAt ?? null,
      }
    })

    return res.json({ attempts: records })
  } catch (err) {
    console.error('GET /api/attempts/me error:', err)
    return res.status(500).json({ error: 'Failed to load attempt history' })
  }
})

// POST /api/attempts/:attemptId/nps -> save the student's NPS rating for a finished attempt
// Body: { score: 0..10, comment?: string }
router.post('/attempts/:attemptId/nps', requireAuth, async (req, res) => {
  try {
    const userId = req.user.id
    const { attemptId } = req.params

    const score = Number(req.body?.score)
    if (!Number.isInteger(score) || score < 0 || score > 10) {
      return res.status(400).json({ error: 'Score must be a whole number from 0 to 10' })
    }

    const rawComment = typeof req.body?.comment === 'string' ? req.body.comment.trim() : ''
    const comment = rawComment ? rawComment.slice(0, NPS_COMMENT_MAX) : null

    const attempt = await P.Attempt.where({ id: attemptId }).first()
    if (!attempt) return res.status(404).json({ error: 'Attempt not found' })
    if (attempt.userId !== userId) {
      return res.status(403).json({ error: 'You do not have access to this attempt' })
    }
    if (attempt.status === 'IN_PROGRESS') {
      return res.status(409).json({ error: 'ATTEMPT_NOT_SUBMITTED' })
    }

    const existing = await P.NpsResponse.where({ attemptId }).first()
    if (existing) {
      return res.status(409).json({ error: 'NPS_ALREADY_SUBMITTED', score: existing.score })
    }

    await P.NpsResponse.create({
      id: randomUUID(),
      attemptId,
      userId,
      testId: attempt.testId,
      score,
      comment,
      createdAt: toUtcTimestampString(new Date()),
    })

    return res.status(201).json({ ok: true, score })
  } catch (err) {
    console.error('POST /api/attempts/:attemptId/nps error:', err)
    return res.status(500).json({ error: 'Failed to save feedback' })
  }
})

export default router