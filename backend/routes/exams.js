import { Router } from 'express'
import { randomUUID } from 'node:crypto'
import { db } from '../db.js'
import { requireAuth } from '../middleware/auth.js'
import { utcText } from '../lib/time.js'

const router = Router()
const P = db.orm.public

function shuffleInPlace(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[arr[i], arr[j]] = [arr[j], arr[i]]
  }
  return arr
}

function formatQuestionForClient(q, marks, negativeMarks) {
  return {
    id: q.id,
    text: q.text,
    type: q.type,
    marks: Number(marks),
    negativeMarks: Number(negativeMarks),
    options: (q.options ?? []).map((opt) => ({
      id: opt.id,
      text: opt.text,
    })),
  }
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

function isDemoTestRecord(test) {
  if (!test) return false
  if (typeof test.slug === 'string' && test.slug.toLowerCase().includes('demo')) {
    return true
  }
  if (Array.isArray(test.access)) {
    return test.access.includes('DEMO')
  }
  return test.access === 'DEMO'
}

// GET /api/exams -> all published exams
router.get('/exams', async (_req, res) => {
  const exams = await P.Exam.where({ status: 'PUBLISHED' })
    .orderBy((e) => e.sortOrder.asc())
    .all()

  res.json(
    exams.map((e) => ({
      id: e.slug,
      name: e.name,
      ...(e.guide ?? {}),
    }))
  )
})

// GET /api/exams/:slug/tests -> published tests of one exam
router.get('/exams/:slug/tests', async (req, res) => {
  const exam = await P.Exam.where({ slug: req.params.slug }).first()
  if (!exam || exam.status !== 'PUBLISHED') {
    return res.status(404).json({ error: 'Exam not found' })
  }

  const tests = await P.Test.where({ examId: exam.id, status: 'PUBLISHED' })
    .orderBy((t) => t.createdAt.asc())
    .all()

  const result = []
  for (const t of tests) {
    const { total } = await P.TestQuestion.where({ testId: t.id }).aggregate((agg) => ({
      total: agg.count(),
    }))
    result.push({
      id: t.slug,
      exam: exam.slug,
      title: t.title,
      duration: t.durationMinutes,
      access: t.access,
      price: t.priceInPaise / 100,
      questionCount: total,
      hasBlueprint: Array.isArray(t.blueprint) && t.blueprint.length > 0,
    })
  }
  res.json(result)
})

// GET /api/tests/:slug -> static test questions WITHOUT correct answers
router.get('/tests/:slug', async (req, res) => {
  const test = await P.Test.where({ slug: req.params.slug }).first()
  if (!test || test.status !== 'PUBLISHED') {
    return res.status(404).json({ error: 'Test not found' })
  }

  const exam = await P.Exam.where({ id: test.examId }).first()

  const links = await P.TestQuestion.where({ testId: test.id })
    .orderBy((l) => l.position.asc())
    .all()

  const questions = (
    await Promise.all(
      links.map(async (link) => {
        const q = await P.Question.where({ id: link.questionId })
          .include('options', (o) => o.orderBy((x) => x.position.asc()))
          .first()

        if (!q || q.status !== 'PUBLISHED') return null

        return {
          id: q.id,
          text: q.text,
          type: q.type,
          marks: Number(link.marks),
          negativeMarks: Number(link.negativeMarks),
          options: q.options.map((opt) => ({ id: opt.id, text: opt.text })),
        }
      })
    )
  ).filter(Boolean)

  res.json({
    id: test.slug,
    exam: exam?.slug ?? null,
    access: test.access,
    title: test.title,
    duration: test.durationMinutes,
    instructions: test.instructions,
    questions,
  })
})

// POST /api/tests/:slug/start -> start blueprint test (unseen only) or static TestQuestion demo test
router.post('/tests/:slug/start', requireAuth, async (req, res) => {
  try {
    const userId = req.user.id
    const test = await P.Test.where({ slug: req.params.slug }).first()
    if (!test || test.status !== 'PUBLISHED') {
      return res.status(404).json({ error: 'Test not found' })
    }

    const exam = await P.Exam.where({ id: test.examId }).first()
    const blueprint = Array.isArray(test.blueprint) ? test.blueprint : null
    const isDemo = isDemoTestRecord(test)

    // Resume an active IN_PROGRESS attempt if not expired
    const inProgress = await P.Attempt.where({
      userId,
      testId: test.id,
      status: 'IN_PROGRESS',
    })
      .orderBy((a) => a.startedAt.desc())
      .all()

    const nowMs = Date.now()
    const activeAttempt = inProgress.find((a) => Date.parse(a.expiresAt) > nowMs)
    if (activeAttempt) {
      const items = await P.AttemptItem.where({ attemptId: activeAttempt.id })
        .orderBy((item) => item.position.asc())
        .all()

      return res.json({
        attemptId: activeAttempt.id,
        expiresAt: activeAttempt.expiresAt,
        id: test.slug,
        exam: exam?.slug ?? null,
        access: test.access,
        title: test.title,
        duration: test.durationMinutes,
        instructions: test.instructions,
        questions: items.map((item) =>
          formatQuestionForClient(
            { id: item.questionId, ...item.snapshot },
            item.marks,
            item.negativeMarks
          )
        ),
      })
    }

    let picked = []

    if (!blueprint || blueprint.length === 0) {
      const links = await P.TestQuestion.where({ testId: test.id })
        .orderBy((l) => l.position.asc())
        .all()

      if (!links || links.length === 0) {
        return res.status(400).json({ error: 'Test has no topic blueprint or questions configured' })
      }

      const loaded = (
        await Promise.all(
          links.map(async (link) => {
            const q = await P.Question.where({ id: link.questionId })
              .include('options', (o) => o.orderBy((x) => x.position.asc()))
              .first()

            if (!q || q.status !== 'PUBLISHED') return null

            return {
              question: q,
              marks: Number(link.marks ?? 1),
              negativeMarks: Number(link.negativeMarks ?? 0),
            }
          })
        )
      ).filter(Boolean)

      if (loaded.length === 0) {
        return res.status(409).json({ error: 'NO_PUBLISHED_QUESTIONS_AVAILABLE' })
      }

      picked = isDemo ? shuffleInPlace([...loaded]) : loaded
    } else {
      // Collect every questionId this user has ever seen across all attempts (full tests)
      const pastAttempts = await P.Attempt.where({ userId }).all()
      const seenIds = new Set()
      for (const att of pastAttempts) {
        const items = await P.AttemptItem.where({ attemptId: att.id }).all()
        for (const item of items) {
          seenIds.add(item.questionId)
        }
      }

      // Load PUBLISHED questions and child topics
      const allPublished = await P.Question.where({ status: 'PUBLISHED' })
        .include('options', (o) => o.orderBy((x) => x.position.asc()))
        .all()

      const allTopics = await P.Topic.all()
      const childrenByParent = new Map()
      for (const t of allTopics) {
        if (!t.parentId) continue
        const list = childrenByParent.get(t.parentId) ?? []
        list.push(t.id)
        childrenByParent.set(t.parentId, list)
      }

      for (const bucket of blueprint) {
        const baseIds = Array.isArray(bucket.topicIds) ? bucket.topicIds : []
        const topicSet = new Set(baseIds)
        for (const tid of baseIds) {
          for (const childId of childrenByParent.get(tid) ?? []) {
            topicSet.add(childId)
          }
        }

        const pool = allPublished.filter(
          (q) => topicSet.has(q.topicId) && !seenIds.has(q.id)
        )
        shuffleInPlace(pool)

        const needed = Number(bucket.count) || 0
        const chosen = pool.slice(0, needed)

        if (chosen.length < needed) {
          return res.status(409).json({
            error: 'INSUFFICIENT_UNSEEN_QUESTIONS',
            bucket: bucket.label ?? baseIds.join(','),
            required: needed,
            available: chosen.length,
          })
        }

        const marks = Number(bucket.marks ?? 1)
        const negativeMarks = Number(bucket.negativeMarks ?? 0)

        for (const q of chosen) {
          seenIds.add(q.id)
          picked.push({ question: q, marks, negativeMarks })
        }
      }

      shuffleInPlace(picked)
    }

    const expiresMs = nowMs + test.durationMinutes * 60 * 1000
    const startedAt = toUtcTimestampString(new Date(nowMs))
    const expiresAt = toUtcTimestampString(new Date(expiresMs))
    const attemptId = randomUUID()

    await P.Attempt.create({
      id: attemptId,
      userId,
      testId: test.id,
      status: 'IN_PROGRESS',
      startedAt,
      expiresAt,
      maxScore: picked.reduce((sum, item) => sum + item.marks, 0),
    })

    for (let i = 0; i < picked.length; i++) {
      const { question, marks, negativeMarks } = picked[i]
      await P.AttemptItem.create({
        id: randomUUID(),
        attemptId,
        questionId: question.id,
        position: i + 1,
        snapshot: {
          text: question.text,
          type: question.type,
          explanation: question.explanation ?? null,
          numericAnswer: question.numericAnswer ?? null,
          numericTolerance: question.numericTolerance ?? null,
          options: (question.options ?? []).map((opt) => ({
            id: opt.id,
            text: opt.text,
            isCorrect: Boolean(opt.isCorrect),
          })),
        },
        marks,
        negativeMarks,
        selectedOptionIds: [],
        markedForReview: false,
      })
    }

    return res.status(201).json({
      attemptId,
      expiresAt,
      id: test.slug,
      exam: exam?.slug ?? null,
      access: test.access,
      title: test.title,
      duration: test.durationMinutes,
      instructions: test.instructions,
      questions: picked.map(({ question, marks, negativeMarks }) =>
        formatQuestionForClient(question, marks, negativeMarks)
      ),
    })
  } catch (err) {
    console.error('POST /api/tests/:slug/start error:', err)
    return res.status(500).json({ error: 'Failed to start test' })
  }
})

export default router