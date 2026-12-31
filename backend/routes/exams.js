import { Router } from 'express'
import { randomUUID } from 'node:crypto'
import { db } from '../db.js'
import { requireAuth } from '../middleware/auth.js'
import { utcText } from '../lib/time.js'

const router = Router()
const P = db.orm.public

const COMPLETED_ATTEMPT_STATUSES = new Set(['SUBMITTED', 'EXPIRED'])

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

function summarizeBlueprint(blueprint) {
  if (!Array.isArray(blueprint) || blueprint.length === 0) {
    return null
  }

  let totalQuestions = 0
  let maxScore = 0
  const marksSet = new Set()
  const negativeMarksSet = new Set()

  const buckets = blueprint.map((b) => {
    const count = Number(b?.count) || 0
    const marks = Number(b?.marks) || 0
    const negativeMarks = Number(b?.negativeMarks) || 0

    totalQuestions += count
    maxScore += count * marks
    marksSet.add(marks)
    negativeMarksSet.add(negativeMarks)

    return {
      label: b?.label ?? 'Section',
      count,
      marks,
      negativeMarks,
    }
  })

  return {
    totalQuestions,
    maxScore: round3(maxScore),
    marksList: Array.from(marksSet),
    negativeMarksList: Array.from(negativeMarksSet),
    buckets,
  }
}

function shuffleInPlace(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[arr[i], arr[j]] = [arr[j], arr[i]]
  }
  return arr
}

function formatQuestionForClient(q, marks, negativeMarks, isRepeat = false) {
  return {
    id: q.id,
    text: q.text,
    type: q.type,
    topicId: q.topicId ?? null,
    topicName: q.topicName ?? null,
    sectionName: q.sectionName ?? null,
    marks: Number(marks),
    negativeMarks: Number(negativeMarks),
    isRepeat: Boolean(isRepeat),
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
    return test.access.includes('FREE_DEMO')
  }
  return test.access === 'FREE_DEMO'
}

function matchesTestPaper(question, test, paperById) {
  if (!test?.paperId) return true
  if (question.paperId === test.paperId) return true

  const testPaperSlug = paperById.get(test.paperId)?.slug ?? null
  const questionPaperSlug = question.paperId ? paperById.get(question.paperId)?.slug ?? null : null
  return Boolean(testPaperSlug && questionPaperSlug && testPaperSlug === questionPaperSlug)
}

function matchesTestExam(question, test) {
  if (!test?.examId) return true
  if (!question.examId) return false
  return question.examId === test.examId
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

  const [tests, papers] = await Promise.all([
    P.Test.where({ examId: exam.id, status: 'PUBLISHED' })
      .orderBy((t) => t.createdAt.asc())
      .all(),
    P.Paper.all(),
  ])
  const paperById = new Map(papers.map((p) => [p.id, p]))

  const result = []
  for (const t of tests) {
    const bpSummary = summarizeBlueprint(t.blueprint)
    const hasBlueprint = Boolean(bpSummary)
    const { total } = await P.TestQuestion.where({ testId: t.id }).aggregate((agg) => ({
      total: agg.count(),
    }))
    const paper = t.paperId ? paperById.get(t.paperId) : null

    result.push({
      id: t.slug,
      exam: exam.slug,
      paperId: t.paperId ?? null,
      paperSlug: paper?.slug ?? null,
      paperName: paper?.name ?? null,
      title: t.title,
      duration: t.durationMinutes,
      access: t.access,
      price: t.priceInPaise / 100,
      questionCount: hasBlueprint ? bpSummary.totalQuestions : total,
      maxScore: hasBlueprint ? bpSummary.maxScore : null,
      hasBlueprint,
    })
  }
  res.json(result)
})

// GET /api/tests/:slug -> test metadata + blueprint summary + static questions (if any)
router.get('/tests/:slug', async (req, res) => {
  const test = await P.Test.where({ slug: req.params.slug }).first()
  if (!test || test.status !== 'PUBLISHED') {
    return res.status(404).json({ error: 'Test not found' })
  }

  const [exam, paper, links, allTopics] = await Promise.all([
    P.Exam.where({ id: test.examId }).first(),
    test.paperId ? P.Paper.where({ id: test.paperId }).first() : Promise.resolve(null),
    P.TestQuestion.where({ testId: test.id }).orderBy((l) => l.position.asc()).all(),
    P.Topic.all(),
  ])
  const topicNameById = new Map(allTopics.map((t) => [t.id, t.name]))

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
          topicId: q.topicId ?? null,
          topicName: topicNameById.get(q.topicId) ?? null,
          sectionName: topicNameById.get(q.topicId) ?? null,
          marks: Number(link.marks),
          negativeMarks: Number(link.negativeMarks),
          options: q.options.map((opt) => ({ id: opt.id, text: opt.text })),
        }
      })
    )
  ).filter(Boolean)

  const blueprintSummary = summarizeBlueprint(test.blueprint)
  const hasBlueprint = Boolean(blueprintSummary)
  const questionCount = hasBlueprint ? blueprintSummary.totalQuestions : questions.length

  res.json({
    id: test.slug,
    exam: exam?.slug ?? null,
    paperId: test.paperId ?? null,
    paperSlug: paper?.slug ?? null,
    paperName: paper?.name ?? null,
    access: test.access,
    title: test.title,
    duration: test.durationMinutes,
    instructions: test.instructions,
    hasBlueprint,
    questionCount,
    maxScore: blueprintSummary?.maxScore ?? null,
    blueprintSummary,
    questions,
  })
})

// POST /api/tests/:slug/start -> start blueprint test (unseen first + seen fallback) or static TestQuestion demo test
router.post('/tests/:slug/start', requireAuth, async (req, res) => {
  try {
    const userId = req.user.id
    const test = await P.Test.where({ slug: req.params.slug }).first()
    if (!test || test.status !== 'PUBLISHED') {
      return res.status(404).json({ error: 'Test not found' })
    }

    const [exam, paper] = await Promise.all([
      P.Exam.where({ id: test.examId }).first(),
      test.paperId ? P.Paper.where({ id: test.paperId }).first() : Promise.resolve(null),
    ])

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
    const activeAttempt = inProgress.find((a) => parseTimestampMs(a.expiresAt) > nowMs)
    if (activeAttempt) {
      const items = await P.AttemptItem.where({ attemptId: activeAttempt.id })
        .orderBy((item) => item.position.asc())
        .all()

      const resumedFallbackCount = items.filter((item) => Boolean(item.snapshot?.isRepeat)).length

      return res.json({
        attemptId: activeAttempt.id,
        expiresAt: activeAttempt.expiresAt,
        id: test.slug,
        exam: exam?.slug ?? null,
        paperId: test.paperId ?? null,
        paperSlug: paper?.slug ?? null,
        paperName: paper?.name ?? null,
        access: test.access,
        title: test.title,
        duration: test.durationMinutes,
        instructions: test.instructions,
        fallbackQuestionCount: resumedFallbackCount,
        questions: items.map((item) =>
          formatQuestionForClient(
            {
              id: item.questionId,
              topicId: item.snapshot?.topicId ?? null,
              topicName: item.snapshot?.topicName ?? null,
              sectionName: item.snapshot?.sectionName ?? null,
              ...item.snapshot,
            },
            item.marks,
            item.negativeMarks,
            Boolean(item.snapshot?.isRepeat)
          )
        ),
      })
    }

    // Require an unused, non-expired PAID order before starting a new paid attempt
    const isPaidTest = test.access === 'PAID' || Number(test.priceInPaise ?? 0) > 0
    let qualifyingOrder = null

    if (isPaidTest) {
      const [orders, testAttempts] = await Promise.all([
        P.Order.where({
          userId,
          testId: test.id,
          status: 'PAID',
        })
          .orderBy((o) => o.createdAt.desc())
          .all(),
        P.Attempt.where({ testId: test.id }).all(),
      ])

      const usedOrderIds = new Set(testAttempts.map((a) => a.orderId).filter(Boolean))

      qualifyingOrder = orders.find((o) => {
        if (usedOrderIds.has(o.id)) return false
        const usableUntilMs = parseTimestampMs(o.usableUntil)
        if (!Number.isNaN(usableUntilMs) && usableUntilMs <= nowMs) return false
        return true
      })

      if (!qualifyingOrder) {
        return res.status(402).json({
          error: 'PAYMENT_REQUIRED',
          testSlug: test.slug,
          priceInPaise: Number(test.priceInPaise ?? 0),
          currency: test.currency ?? 'INR',
        })
      }
    }

    let picked = []
    let fallbackQuestionCount = 0

    if (!blueprint || blueprint.length === 0) {
      const [links, allTopics] = await Promise.all([
        P.TestQuestion.where({ testId: test.id }).orderBy((l) => l.position.asc()).all(),
        P.Topic.all(),
      ])
      const topicNameById = new Map(allTopics.map((t) => [t.id, t.name]))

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

            const topicName = topicNameById.get(q.topicId) ?? null
            return {
              question: q,
              topicName,
              sectionName: topicName,
              marks: Number(link.marks ?? 1),
              negativeMarks: Number(link.negativeMarks ?? 0),
              isRepeat: false,
            }
          })
        )
      ).filter(Boolean)

      if (loaded.length === 0) {
        return res.status(409).json({ error: 'NO_PUBLISHED_QUESTIONS_AVAILABLE' })
      }

      picked = isDemo ? shuffleInPlace([...loaded]) : loaded
    } else {
      // Scoped to this user + testId (avoids cross-test pool drain); batch AttemptItem reads
      const pastAttempts = await P.Attempt.where({ userId, testId: test.id }).all()
      const finalizedAttempts = pastAttempts.filter((att) =>
        COMPLETED_ATTEMPT_STATUSES.has(att.status)
      )

      // Map<questionId, { lastSeenMs: number, needsRetry: boolean }>
      const historyByQuestionId = new Map()

      const itemBatches = await Promise.all(
        finalizedAttempts.map((att) => P.AttemptItem.where({ attemptId: att.id }).all())
      )

      for (let i = 0; i < finalizedAttempts.length; i++) {
        const att = finalizedAttempts[i]
        const seenMs = parseTimestampMs(att.submittedAt || att.startedAt) || 0
        for (const item of itemBatches[i]) {
          const prev = historyByQuestionId.get(item.questionId)
          const needsRetry =
            item.isCorrect === false || item.isCorrect === null || item.isCorrect === undefined
          if (!prev || seenMs >= prev.lastSeenMs) {
            historyByQuestionId.set(item.questionId, { lastSeenMs: seenMs, needsRetry })
          }
        }
      }

      const [allPublished, allTopics, allPapers] = await Promise.all([
        P.Question.where({ status: 'PUBLISHED' })
          .include('options', (o) => o.orderBy((x) => x.position.asc()))
          .all(),
        P.Topic.all(),
        P.Paper.all(),
      ])

      const paperById = new Map(allPapers.map((p) => [p.id, p]))
      const topicNameById = new Map(allTopics.map((t) => [t.id, t.name]))

      const pickedInThisTest = new Set()

      for (const bucket of blueprint) {
        const baseIds = Array.isArray(bucket.topicIds) ? bucket.topicIds : []
        const topicSet = new Set(baseIds)

        const availablePool = allPublished.filter(
          (q) =>
            !pickedInThisTest.has(q.id) &&
            matchesTestExam(q, test) &&
            matchesTestPaper(q, test, paperById) &&
            topicSet.has(q.topicId)
        )

        const unseenPool = shuffleInPlace(
          availablePool.filter((q) => !historyByQuestionId.has(q.id))
        )

        const seenFallbackPool = availablePool
          .filter((q) => historyByQuestionId.has(q.id))
          .sort((a, b) => {
            const ha = historyByQuestionId.get(a.id)
            const hb = historyByQuestionId.get(b.id)
            // 1. Wrong/unanswered first, 2. oldest-attempted first, 3. slight jitter for ties
            if (ha.needsRetry !== hb.needsRetry) return ha.needsRetry ? -1 : 1
            if (ha.lastSeenMs !== hb.lastSeenMs) return ha.lastSeenMs - hb.lastSeenMs
            return Math.random() - 0.5
          })

        const needed = Number(bucket.count) || 0
        const chosenUnseen = unseenPool.slice(0, needed)
        const stillNeeded = Math.max(0, needed - chosenUnseen.length)
        const chosenFallback = stillNeeded > 0 ? seenFallbackPool.slice(0, stillNeeded) : []

        if (chosenUnseen.length + chosenFallback.length < needed) {
          return res.status(409).json({
            error: 'INSUFFICIENT_QUESTIONS',
            bucket: bucket.label ?? baseIds.join(','),
            paperId: test.paperId ?? null,
            required: needed,
            available: chosenUnseen.length + chosenFallback.length,
          })
        }

        fallbackQuestionCount += chosenFallback.length

        const marks = Number(bucket.marks ?? 1)
        const negativeMarks = Number(bucket.negativeMarks ?? 0)
        const sectionName = bucket.label ?? null

        for (const q of chosenUnseen) {
          const topicName = topicNameById.get(q.topicId) ?? sectionName
          pickedInThisTest.add(q.id)
          picked.push({ question: q, topicName, sectionName, marks, negativeMarks, isRepeat: false })
        }
        for (const q of chosenFallback) {
          const topicName = topicNameById.get(q.topicId) ?? sectionName
          pickedInThisTest.add(q.id)
          picked.push({ question: q, topicName, sectionName, marks, negativeMarks, isRepeat: true })
        }
      }
    }

    const expiresMs = nowMs + test.durationMinutes * 60 * 1000
    const startedAt = toUtcTimestampString(new Date(nowMs))
    const expiresAt = toUtcTimestampString(new Date(expiresMs))
    const attemptId = randomUUID()

    await P.Attempt.create({
      id: attemptId,
      userId,
      testId: test.id,
      ...(qualifyingOrder ? { orderId: qualifyingOrder.id } : {}),
      status: 'IN_PROGRESS',
      startedAt,
      expiresAt,
      maxScore: picked.reduce((sum, item) => sum + item.marks, 0),
    })

    for (let i = 0; i < picked.length; i++) {
      const { question, topicName, sectionName, marks, negativeMarks, isRepeat } = picked[i]
      await P.AttemptItem.create({
        id: randomUUID(),
        attemptId,
        questionId: question.id,
        position: i + 1,
        snapshot: {
          text: question.text,
          type: question.type,
          topicId: question.topicId ?? null,
          topicName,
          sectionName: sectionName ?? null,
          examId: question.examId ?? null,
          paperId: question.paperId ?? null,
          explanation: question.explanation ?? null,
          numericAnswer: question.numericAnswer ?? null,
          numericTolerance: question.numericTolerance ?? null,
          isRepeat: Boolean(isRepeat),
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
      paperId: test.paperId ?? null,
      paperSlug: paper?.slug ?? null,
      paperName: paper?.name ?? null,
      access: test.access,
      title: test.title,
      duration: test.durationMinutes,
      instructions: test.instructions,
      fallbackQuestionCount,
      questions: picked.map(({ question, topicName, sectionName, marks, negativeMarks, isRepeat }) =>
        formatQuestionForClient({ ...question, topicName, sectionName }, marks, negativeMarks, isRepeat)
      ),
    })
  } catch (err) {
    console.error('POST /api/tests/:slug/start error:', err)
    return res.status(500).json({ error: 'Failed to start test' })
  }
})

export default router