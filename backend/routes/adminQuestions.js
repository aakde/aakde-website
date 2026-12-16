import { Router } from 'express'
import { randomUUID } from 'node:crypto'
import { db } from '../db.js'
import { requireRole } from '../middleware/auth.js'
import { utcText } from '../lib/time.js'

const router = Router()
const P = db.orm.public

const ALLOWED_STATUS = new Set(['DRAFT', 'REVIEWED', 'PUBLISHED', 'RETIRED'])
const ALLOWED_TYPES = new Set(['SINGLE_CHOICE', 'MULTIPLE_SELECT', 'NUMERICAL'])
const ALLOWED_DIFFICULTY = new Set(['EASY', 'MEDIUM', 'HARD'])

const TYPE_ALIASES = {
  MCQ: 'SINGLE_CHOICE',
  SINGLE: 'SINGLE_CHOICE',
  SINGLE_CHOICE: 'SINGLE_CHOICE',
  MSQ: 'MULTIPLE_SELECT',
  MULTI_SELECT: 'MULTIPLE_SELECT',
  MULTIPLE_SELECT: 'MULTIPLE_SELECT',
  NAT: 'NUMERICAL',
  NUMERIC: 'NUMERICAL',
  NUMERICAL: 'NUMERICAL',
}

const STATUS_ALIASES = {
  ARCHIVED: 'RETIRED',
  DRAFT: 'DRAFT',
  REVIEWED: 'REVIEWED',
  PUBLISHED: 'PUBLISHED',
  RETIRED: 'RETIRED',
}

function normalizeQuestionType(rawType, fallback = 'SINGLE_CHOICE') {
  if (rawType === undefined || rawType === null || String(rawType).trim() === '') {
    return fallback
  }
  const key = String(rawType).trim().toUpperCase()
  return TYPE_ALIASES[key] ?? null
}

function normalizeQuestionStatus(rawStatus, fallback = 'PUBLISHED') {
  if (rawStatus === undefined || rawStatus === null || String(rawStatus).trim() === '') {
    return fallback
  }
  const key = String(rawStatus).trim().toUpperCase()
  return STATUS_ALIASES[key] ?? null
}

function normalizeOptions(rawOptions = [], questionType = 'SINGLE_CHOICE') {
  if (questionType === 'NUMERICAL') return []
  if (!Array.isArray(rawOptions)) return []
  return rawOptions
    .map((opt, idx) => ({
      id: opt?.id ? String(opt.id) : randomUUID(),
      text: String(opt?.text ?? '').trim(),
      isCorrect: Boolean(opt?.isCorrect),
      position: Number.isInteger(Number(opt?.position)) ? Number(opt.position) : idx + 1,
    }))
    .filter((opt) => opt.text.length > 0)
}

function validateQuestionPayload(body, { partial = false, existing = null } = {}) {
  const errors = {}
  const data = {}

  if (!partial || body.text !== undefined) {
    const text = String(body.text ?? '').trim()
    if (!text) errors.text = 'Question text is required.'
    else data.text = text
  }

  if (!partial || body.topicId !== undefined) {
    const topicId = String(body.topicId ?? '').trim()
    if (!topicId) errors.topicId = 'Topic is required.'
    else data.topicId = topicId
  }

  if (!partial || body.examId !== undefined) {
    const rawExamId = body.examId === null || body.examId === '' ? null : String(body.examId).trim()
    data.examId = rawExamId
  }

  if (!partial || body.paperId !== undefined) {
    const rawPaperId =
      body.paperId === null || body.paperId === '' ? null : String(body.paperId).trim()
    data.paperId = rawPaperId
  }

  const normalizedExistingType = normalizeQuestionType(existing?.type, 'SINGLE_CHOICE')
  const nextType =
    body.type !== undefined
      ? normalizeQuestionType(body.type, null)
      : normalizedExistingType

  if (!partial || body.type !== undefined) {
    if (!nextType || !ALLOWED_TYPES.has(nextType)) {
      errors.type = 'Type must be SINGLE_CHOICE, MULTIPLE_SELECT, or NUMERICAL.'
    } else {
      data.type = nextType
    }
  }

  if (!partial || body.difficulty !== undefined) {
    const difficulty = String(body.difficulty ?? 'MEDIUM').toUpperCase()
    if (!ALLOWED_DIFFICULTY.has(difficulty)) {
      errors.difficulty = 'Difficulty must be EASY, MEDIUM, or HARD.'
    } else {
      data.difficulty = difficulty
    }
  }

  if (!partial || body.status !== undefined) {
    const status = normalizeQuestionStatus(body.status, partial ? null : 'PUBLISHED')
    if (!status || !ALLOWED_STATUS.has(status)) {
      errors.status = 'Status must be DRAFT, REVIEWED, PUBLISHED, or RETIRED.'
    } else {
      data.status = status
    }
  }

  if (body.explanation !== undefined) {
    const exp = String(body.explanation ?? '').trim()
    data.explanation = exp.length > 0 ? exp : null
  } else if (!partial) {
    data.explanation = null
  }

  const effectiveType = data.type ?? nextType ?? normalizedExistingType
  if (effectiveType === 'NUMERICAL') {
    const hasNumericInput =
      body.numericAnswer !== undefined &&
      body.numericAnswer !== '' &&
      body.numericAnswer !== null

    if (!partial) {
      const num = Number(body.numericAnswer)
      if (!hasNumericInput || Number.isNaN(num)) {
        errors.numericAnswer = 'Numeric answer is required for NUMERICAL questions.'
      } else {
        data.numericAnswer = num
      }
    } else if (body.numericAnswer !== undefined) {
      const num = Number(body.numericAnswer)
      if (body.numericAnswer === '' || body.numericAnswer === null || Number.isNaN(num)) {
        errors.numericAnswer = 'Numeric answer must be a valid number.'
      } else {
        data.numericAnswer = num
      }
    } else if (
      normalizedExistingType !== 'NUMERICAL' ||
      existing?.numericAnswer === null ||
      existing?.numericAnswer === undefined
    ) {
      errors.numericAnswer = 'Numeric answer is required when switching to NUMERICAL.'
    }

    if (body.numericTolerance !== undefined && body.numericTolerance !== '' && body.numericTolerance !== null) {
      const tol = Number(body.numericTolerance)
      if (Number.isNaN(tol) || tol < 0) {
        errors.numericTolerance = 'Tolerance must be a non-negative number.'
      } else {
        data.numericTolerance = tol
      }
    } else if (!partial || normalizedExistingType !== 'NUMERICAL') {
      data.numericTolerance = 0
    }
  } else {
    data.numericAnswer = null
    data.numericTolerance = null
  }

  return { data, errors }
}

function buildTopicAncestorsMap(topics = []) {
  const parentById = new Map(topics.map((t) => [t.id, t.parentId ?? null]))
  const selfAndAncestors = new Map()

  for (const t of topics) {
    const chain = new Set([t.id])
    let curr = t.parentId ?? null
    while (curr && !chain.has(curr)) {
      chain.add(curr)
      curr = parentById.get(curr) ?? null
    }
    selfAndAncestors.set(t.id, chain)
  }
  return selfAndAncestors
}

async function loadExamContext(topics = []) {
  const [allExams, allPapers, allTests, allLinks] = await Promise.all([
    P.Exam.orderBy((e) => e.sortOrder.asc()).all(),
    P.Paper.all(),
    P.Test.all(),
    P.TestQuestion.all(),
  ])

  const examById = new Map(
    allExams.map((e) => [e.id, { id: e.id, slug: e.slug, name: e.name }])
  )
  const paperById = new Map(
    allPapers.map((p) => [p.id, { id: p.id, slug: p.slug, name: p.name, examId: p.examId }])
  )
  const testById = new Map(allTests.map((t) => [t.id, t]))

  const directExamsByQuestion = new Map()
  for (const link of allLinks) {
    const test = testById.get(link.testId)
    const exam = test ? examById.get(test.examId) : null
    if (!exam) continue
    const map = directExamsByQuestion.get(link.questionId) ?? new Map()
    map.set(exam.id, exam)
    directExamsByQuestion.set(link.questionId, map)
  }

  const examsByBlueprintTopic = new Map()
  for (const test of allTests) {
    const exam = examById.get(test.examId)
    if (!exam || !Array.isArray(test.blueprint)) continue
    for (const bucket of test.blueprint) {
      for (const tid of bucket?.topicIds ?? []) {
        const map = examsByBlueprintTopic.get(tid) ?? new Map()
        map.set(exam.id, exam)
        examsByBlueprintTopic.set(tid, map)
      }
    }
  }

  const ancestorsByTopic = buildTopicAncestorsMap(topics)

  const getExamsForQuestion = (question) => {
    const merged = new Map()
    if (question.examId && examById.has(question.examId)) {
      const directExam = examById.get(question.examId)
      merged.set(directExam.id, directExam)
    }
    for (const [eid, exam] of directExamsByQuestion.get(question.id) ?? []) {
      merged.set(eid, exam)
    }
    for (const tid of ancestorsByTopic.get(question.topicId) ?? [question.topicId]) {
      for (const [eid, exam] of examsByBlueprintTopic.get(tid) ?? []) {
        merged.set(eid, exam)
      }
    }
    return Array.from(merged.values())
  }

  return {
    exams: allExams.map((e) => ({ id: e.id, slug: e.slug, name: e.name })),
    papers: allPapers.map((p) => ({ id: p.id, slug: p.slug, name: p.name, examId: p.examId })),
    paperById,
    getExamsForQuestion,
  }
}

// GET /api/admin/questions -> list questions, topics, exams, papers, and options
// GET /api/admin/questions?q=...&topicId=...&examId=...&paperId=...&page=1&limit=15
router.get('/admin/questions', requireRole('STAFF', 'ADMIN'), async (req, res) => {
  try {
    const search = String(req.query.q ?? '').trim().toLowerCase()
    const topicId = String(req.query.topicId ?? '').trim()
    const examId = String(req.query.examId ?? '').trim()
    const paperId = String(req.query.paperId ?? '').trim()
    const status = normalizeQuestionStatus(req.query.status, '')
    const page = Math.max(1, Number.parseInt(req.query.page ?? '1', 10) || 1)
    const limit = Math.min(100, Math.max(1, Number.parseInt(req.query.limit ?? '15', 10) || 15))

    const [questions, topics, options] = await Promise.all([
      P.Question.orderBy((q) => q.createdAt.desc()).all(),
      P.Topic.orderBy((t) => t.name.asc()).all(),
      P.QuestionOption.orderBy((o) => o.position.asc()).all(),
    ])

    const { exams, papers, paperById, getExamsForQuestion } = await loadExamContext(topics)
    const topicMap = new Map(topics.map((t) => [t.id, t]))
    const optionsByQuestion = new Map()
    for (const opt of options) {
      const list = optionsByQuestion.get(opt.questionId) ?? []
      list.push(opt)
      optionsByQuestion.set(opt.questionId, list)
    }

    const enrichedAll = questions.map((q) => {
      const linkedExams = getExamsForQuestion(q)
      const paper = q.paperId ? paperById.get(q.paperId) ?? null : null
      return {
        ...q,
        topicName: topicMap.get(q.topicId)?.name ?? q.topicId,
        paperSlug: paper?.slug ?? null,
        paperName: paper?.name ?? null,
        exams: linkedExams,
        examNames: linkedExams.map((e) => e.name),
      }
    })

    const filteredAll = enrichedAll.filter((q) => {
      if (topicId && q.topicId !== topicId) return false
      if (examId && q.examId !== examId && !q.exams.some((e) => e.id === examId || e.slug === examId)) {
        return false
      }
      if (paperId && q.paperId !== paperId && q.paperSlug !== paperId) return false
      if (status && ALLOWED_STATUS.has(status) && q.status !== status) return false
      if (search) {
        const tName = String(q.topicName ?? '').toLowerCase()
        const eNames = q.examNames.join(' ').toLowerCase()
        const pName = String(q.paperName ?? '').toLowerCase()
        const qText = String(q.text ?? '').toLowerCase()
        if (
          !qText.includes(search) &&
          !tName.includes(search) &&
          !eNames.includes(search) &&
          !pName.includes(search) &&
          !q.id.toLowerCase().includes(search)
        ) {
          return false
        }
      }
      return true
    })

    const total = filteredAll.length
    const start = (page - 1) * limit
    const paged = filteredAll.slice(start, start + limit).map((q) => ({
      ...q,
      options: optionsByQuestion.get(q.id) ?? [],
    }))

    res.json({ questions: paged, topics, exams, papers, total, page, limit })
  } catch (err) {
    console.error('GET /api/admin/questions error:', err)
    res.status(500).json({ error: 'Failed to load questions' })
  }
})

// POST /api/admin/questions -> create question + options
router.post('/admin/questions', requireRole('STAFF', 'ADMIN'), async (req, res) => {
  try {
    const body = req.body ?? {}
    const { data, errors } = validateQuestionPayload(body, { partial: false })
    const options = normalizeOptions(body.options, data.type)

    if (data.type && data.type !== 'NUMERICAL') {
      if (options.length < 2) {
        errors.options = 'Provide at least 2 non-empty options.'
      } else if (!options.some((o) => o.isCorrect)) {
        errors.options = 'Mark at least one option as the correct answer.'
      }
    }

    if (Object.keys(errors).length) {
      return res.status(400).json({
        error: Object.values(errors).join(' '),
        errors,
      })
    }

    const topic = await P.Topic.where({ id: data.topicId }).first()
    if (!topic) {
      return res.status(400).json({
        error: 'Selected topic does not exist.',
        errors: { topicId: 'Selected topic does not exist.' },
      })
    }

    const now = utcText()
    const questionId = randomUUID()

    const created = await P.Question.create({
      id: questionId,
      ...data,
      createdAt: now,
      updatedAt: now,
    })

    for (const opt of options) {
      await P.QuestionOption.create({
        id: opt.id,
        questionId,
        text: opt.text,
        isCorrect: opt.isCorrect,
        position: opt.position,
      })
    }

    const allTopics = await P.Topic.all()
    const { paperById, getExamsForQuestion } = await loadExamContext(allTopics)
    const linkedExams = getExamsForQuestion(created)
    const paper = created.paperId ? paperById.get(created.paperId) ?? null : null

    res.status(201).json({
      question: {
        ...created,
        topicName: topic.name,
        paperSlug: paper?.slug ?? null,
        paperName: paper?.name ?? null,
        exams: linkedExams,
        examNames: linkedExams.map((e) => e.name),
        options,
      },
    })
  } catch (err) {
    console.error('POST /api/admin/questions error:', err)
    res.status(500).json({ error: 'Failed to create question' })
  }
})

// PATCH /api/admin/questions/:id -> update question, answer/explanation, and options
router.patch('/admin/questions/:id', requireRole('STAFF', 'ADMIN'), async (req, res) => {
  try {
    const existing = await P.Question.where({ id: req.params.id }).first()
    if (!existing) {
      return res.status(404).json({ error: 'Question not found.' })
    }

    const body = req.body ?? {}
    const { data, errors } = validateQuestionPayload(body, { partial: true, existing })
    const finalType = data.type ?? normalizeQuestionType(existing.type, 'SINGLE_CHOICE')

    let nextOptions = null
    if (finalType === 'NUMERICAL') {
      nextOptions = []
    } else if (body.options !== undefined || normalizeQuestionType(existing.type, 'SINGLE_CHOICE') === 'NUMERICAL') {
      nextOptions = normalizeOptions(body.options ?? [], finalType)
      if (nextOptions.length < 2) {
        errors.options = 'Provide at least 2 non-empty options.'
      } else if (!nextOptions.some((o) => o.isCorrect)) {
        errors.options = 'Mark at least one option as the correct answer.'
      }
    }

    if (Object.keys(errors).length) {
      return res.status(400).json({
        error: Object.values(errors).join(' '),
        errors,
      })
    }

    if (data.topicId) {
      const topic = await P.Topic.where({ id: data.topicId }).first()
      if (!topic) {
        return res.status(400).json({
          error: 'Selected topic does not exist.',
          errors: { topicId: 'Selected topic does not exist.' },
        })
      }
    }

    const updated = await P.Question.where({ id: existing.id }).update({
      ...data,
      updatedAt: utcText(),
    })

    if (nextOptions !== null) {
      const currentOpts = await P.QuestionOption.where({ questionId: existing.id }).all()
      const currentIds = new Set(currentOpts.map((o) => o.id))
      const incomingIds = new Set(nextOptions.map((o) => o.id))

      for (const oldOpt of currentOpts) {
        if (!incomingIds.has(oldOpt.id)) {
          await P.QuestionOption.where({ id: oldOpt.id }).delete()
        }
      }

      for (const opt of nextOptions) {
        if (currentIds.has(opt.id)) {
          await P.QuestionOption.where({ id: opt.id }).update({
            text: opt.text,
            isCorrect: opt.isCorrect,
            position: opt.position,
          })
        } else {
          await P.QuestionOption.create({
            id: opt.id,
            questionId: existing.id,
            text: opt.text,
            isCorrect: opt.isCorrect,
            position: opt.position,
          })
        }
      }
    }

    const finalOptions =
      finalType === 'NUMERICAL'
        ? []
        : await P.QuestionOption.where({ questionId: existing.id })
            .orderBy((o) => o.position.asc())
            .all()

    const effectiveTopicId = data.topicId ?? existing.topicId
    const [topicRecord, allTopics] = await Promise.all([
      P.Topic.where({ id: effectiveTopicId }).first(),
      P.Topic.all(),
    ])
    const { paperById, getExamsForQuestion } = await loadExamContext(allTopics)
    const mergedQuestion = updated ?? { ...existing, ...data }
    const linkedExams = getExamsForQuestion(mergedQuestion)
    const paper = mergedQuestion.paperId ? paperById.get(mergedQuestion.paperId) ?? null : null

    res.json({
      question: {
        ...mergedQuestion,
        topicName: topicRecord?.name ?? effectiveTopicId,
        paperSlug: paper?.slug ?? null,
        paperName: paper?.name ?? null,
        exams: linkedExams,
        examNames: linkedExams.map((e) => e.name),
        options: finalOptions,
      },
    })
  } catch (err) {
    console.error('PATCH /api/admin/questions/:id error:', err)
    res.status(500).json({ error: 'Failed to update question' })
  }
})

// DELETE /api/admin/questions/:id -> delete if unreferenced by attempts, or retire if used in attempts
router.delete('/admin/questions/:id', requireRole('STAFF', 'ADMIN'), async (req, res) => {
  try {
    const existing = await P.Question.where({ id: req.params.id }).first()
    if (!existing) {
      return res.status(404).json({ error: 'Question not found.' })
    }

    const usedInAttempt = await P.AttemptItem.where({ questionId: existing.id }).first()
    if (usedInAttempt) {
      await P.Question.where({ id: existing.id }).update({
        status: 'RETIRED',
        updatedAt: utcText(),
      })
      return res.json({
        ok: true,
        retired: true,
        message: 'Question is part of student attempts, so it was retired instead of deleted.',
      })
    }

    const testLinks = await P.TestQuestion.where({ questionId: existing.id }).all()
    for (const link of testLinks) {
      await P.TestQuestion.where({ id: link.id }).delete()
    }

    const opts = await P.QuestionOption.where({ questionId: existing.id }).all()
    for (const opt of opts) {
      await P.QuestionOption.where({ id: opt.id }).delete()
    }

    await P.Question.where({ id: existing.id }).delete()
    res.json({ ok: true, deleted: true })
  } catch (err) {
    console.error('DELETE /api/admin/questions/:id error:', err)
    res.status(500).json({ error: 'Failed to delete question' })
  }
})

export default router