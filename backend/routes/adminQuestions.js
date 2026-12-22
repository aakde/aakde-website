import { Router } from 'express'
import { randomUUID } from 'node:crypto'
import { db } from '../db.js'
import { requireRole } from '../middleware/auth.js'
import { utcText, toTime } from '../lib/time.js'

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
      position: Number.isInteger(Number(opt?.position)) ? Number(opt?.position) : idx + 1,
    }))
    .filter((opt) => opt.text.length > 0)
}

function readLinks(body = {}) {
  const toIds = (value) => [
    ...new Set(
      (Array.isArray(value) ? value : [])
        .map((item) => String(item ?? '').trim())
        .filter(Boolean)
    ),
  ]

  return {
    hasExamIds: body.examIds !== undefined,
    hasPaperIds: body.paperIds !== undefined,
    examIds: toIds(body.examIds),
    paperIds: toIds(body.paperIds),
  }
}

function readProvenanceRows(body = {}) {
  const hasRows = Array.isArray(body.yearMonthPaperRows)
  if (!hasRows) return { hasRows: false, rows: [] }

  const seen = new Set()
  const rows = []

  for (const raw of body.yearMonthPaperRows) {
    const examId = String(raw?.examId ?? '').trim()
    const paperIdRaw = raw?.paperId
    const paperId =
      paperIdRaw === null || paperIdRaw === undefined || String(paperIdRaw).trim() === ''
        ? null
        : String(paperIdRaw).trim()

    const yearNum = Number(raw?.year)
    const year = Number.isInteger(yearNum) && yearNum > 0 ? yearNum : null

    const monthRaw = raw?.month
    const monthNum =
      monthRaw === null || monthRaw === undefined || String(monthRaw).trim() === ''
        ? 0
        : Number(monthRaw)
    const month = Number.isInteger(monthNum) && monthNum >= 0 && monthNum <= 12 ? monthNum : null

    if (!examId || !year || month === null) {
      return {
        hasRows: true,
        error: 'Each provenance row requires a valid exam, year, and month (0–12).',
      }
    }

    const dedupeKey = `${examId}::${year}::${month}`
    if (seen.has(dedupeKey)) continue
    seen.add(dedupeKey)

    rows.push({ examId, year, month, paperId })
  }

  return { hasRows: true, rows }
}

async function resolveProvenanceRows(rows, paperById, examById) {
  for (const row of rows) {
    if (!examById.has(row.examId)) {
      return { error: 'A provenance row references an exam that does not exist.' }
    }
    if (row.paperId) {
      const paper = paperById.get(row.paperId)
      if (!paper) {
        return { error: 'A provenance row references a paper that does not exist.' }
      }
      if (paper.examId && paper.examId !== row.examId) {
        return { error: 'A provenance row paper does not belong to its selected exam.' }
      }
    }
  }
  return { rows }
}

async function resolveLinks({ examIds, paperIds }) {
  const papers = await Promise.all(
    paperIds.map((id) => P.Paper.where({ id }).first())
  )
  if (papers.some((paper) => !paper)) {
    return { error: 'A selected paper does not exist.' }
  }

  // A selected paper implies its parent exam.
  const impliedExamIds = papers.map((paper) => paper.examId).filter(Boolean)
  const mergedExamIds = [...new Set([...examIds, ...impliedExamIds])]

  const exams = await Promise.all(
    mergedExamIds.map((id) => P.Exam.where({ id }).first())
  )
  if (exams.some((exam) => !exam)) {
    return { error: 'A selected exam does not exist.' }
  }

  return {
    examIds: mergedExamIds,
    paperIds,
  }
}

async function syncLinks(questionId, examIds, paperIds) {
  const targetExamSet = new Set(examIds)
  const targetPaperSet = new Set(paperIds)

  const existingExams = await P.QuestionExam.where({ questionId }).all()
  const existingExamIds = new Set(existingExams.map((row) => row.examId))

  await Promise.all([
    ...existingExams
      .filter((row) => !targetExamSet.has(row.examId))
      .map((row) =>
        P.QuestionExam.where({ questionId, examId: row.examId }).delete()
      ),
    ...examIds
      .filter((examId) => !existingExamIds.has(examId))
      .map((examId) => P.QuestionExam.create({ questionId, examId })),
  ])

  const existingPapers = await P.QuestionPaper.where({ questionId }).all()
  const existingPaperIds = new Set(existingPapers.map((row) => row.paperId))

  await Promise.all([
    ...existingPapers
      .filter((row) => !targetPaperSet.has(row.paperId))
      .map((row) =>
        P.QuestionPaper.where({ questionId, paperId: row.paperId }).delete()
      ),
    ...paperIds
      .filter((paperId) => !existingPaperIds.has(paperId))
      .map((paperId) => P.QuestionPaper.create({ questionId, paperId })),
  ])
}

async function syncProvenanceRows(questionId, rows) {
  if (!P.ExamYearMonthPaperQuestion) return

  const existing = await P.ExamYearMonthPaperQuestion.where({ questionId }).all()
  const keyOf = (r) => `${r.examId}::${r.year}::${r.month}`
  const desiredMap = new Map(rows.map((r) => [keyOf(r), r]))

  for (const oldRow of existing) {
    const key = keyOf(oldRow)
    if (!desiredMap.has(key)) {
      await P.ExamYearMonthPaperQuestion.where({
        questionId,
        examId: oldRow.examId,
        year: oldRow.year,
        month: oldRow.month,
      }).delete()
    }
  }

  for (const row of rows) {
    const key = keyOf(row)
    const match = existing.find((r) => keyOf(r) === key)
    if (!match) {
      await P.ExamYearMonthPaperQuestion.create({
        questionId,
        examId: row.examId,
        year: row.year,
        month: row.month,
        paperId: row.paperId ?? null,
      })
    } else if (match.paperId !== (row.paperId ?? null)) {
      await P.ExamYearMonthPaperQuestion.where({
        questionId,
        examId: row.examId,
        year: row.year,
        month: row.month,
      }).update({
        paperId: row.paperId ?? null,
      })
    }
  }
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

  if (body.sourceCode !== undefined) {
    const code = String(body.sourceCode ?? '').trim()
    data.sourceCode = code.length > 0 ? code : null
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

async function checkExamPaper(data) {
  if (data.examId) {
    const exam = await P.Exam.where({ id: data.examId }).first()
    if (!exam) return 'Selected exam does not exist.'
  }
  if (data.paperId) {
    const paper = await P.Paper.where({ id: data.paperId }).first()
    if (!paper) return 'Selected paper does not exist.'
    if (data.examId && paper.examId !== data.examId) {
      return 'That paper does not belong to the selected exam.'
    }
    if (!data.examId) data.examId = paper.examId
  }
  return null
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
  const [allExams, allPapers, allTests, allLinks, questionExams, questionPapers, provenanceRows] =
    await Promise.all([
      P.Exam.orderBy((e) => e.sortOrder.asc()).all(),
      P.Paper.all(),
      P.Test.all(),
      P.TestQuestion.all(),
      P.QuestionExam.all(),
      P.QuestionPaper.all(),
      P.ExamYearMonthPaperQuestion ? P.ExamYearMonthPaperQuestion.all() : Promise.resolve([]),
    ])

  const examById = new Map(
    allExams.map((e) => [e.id, { id: e.id, slug: e.slug, name: e.name }])
  )
  const paperById = new Map(
    allPapers.map((p) => [p.id, { id: p.id, slug: p.slug, name: p.name, examId: p.examId }])
  )
  const testById = new Map(allTests.map((t) => [t.id, t]))

  const joinedExamsByQuestion = new Map()
  for (const row of questionExams) {
    const set = joinedExamsByQuestion.get(row.questionId) ?? new Set()
    set.add(row.examId)
    joinedExamsByQuestion.set(row.questionId, set)
  }

  const joinedPapersByQuestion = new Map()
  for (const row of questionPapers) {
    const set = joinedPapersByQuestion.get(row.questionId) ?? new Set()
    set.add(row.paperId)
    joinedPapersByQuestion.set(row.questionId, set)
  }

  const provenanceByQuestion = new Map()
  for (const row of provenanceRows) {
    const exam = examById.get(row.examId)
    const paper = row.paperId ? paperById.get(row.paperId) ?? null : null
    const list = provenanceByQuestion.get(row.questionId) ?? []
    list.push({
      examId: row.examId,
      examName: exam?.name ?? row.examId,
      examSlug: exam?.slug ?? null,
      year: row.year,
      month: row.month ?? 0,
      paperId: row.paperId ?? null,
      paperName: paper?.name ?? null,
      paperSlug: paper?.slug ?? null,
    })
    provenanceByQuestion.set(row.questionId, list)
  }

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

  const getPaperIdsForQuestion = (question) => {
    const ids = new Set(joinedPapersByQuestion.get(question.id) ?? [])
    if (question.paperId) ids.add(question.paperId)
    for (const row of provenanceByQuestion.get(question.id) ?? []) {
      if (row.paperId) ids.add(row.paperId)
    }
    return Array.from(ids)
  }

  const getExamIdsForQuestion = (question) => {
    const ids = new Set(joinedExamsByQuestion.get(question.id) ?? [])
    if (question.examId) ids.add(question.examId)
    for (const pid of getPaperIdsForQuestion(question)) {
      const parentExamId = paperById.get(pid)?.examId
      if (parentExamId) ids.add(parentExamId)
    }
    for (const row of provenanceByQuestion.get(question.id) ?? []) {
      if (row.examId) ids.add(row.examId)
    }
    return Array.from(ids)
  }

  const getExamsForQuestion = (question) => {
    const merged = new Map()
    for (const eid of getExamIdsForQuestion(question)) {
      const exam = examById.get(eid)
      if (exam) merged.set(exam.id, exam)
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
    examById,
    paperById,
    provenanceByQuestion,
    getExamIdsForQuestion,
    getPaperIdsForQuestion,
    getExamsForQuestion,
  }
}

function buildQuestionResponse(question, ctx, topicName, options = []) {
  const linkedExams = ctx.getExamsForQuestion(question)
  const examIds = ctx.getExamIdsForQuestion(question)
  const paperIds = ctx.getPaperIdsForQuestion(question)
  const primaryPaperId = question.paperId ?? paperIds[0] ?? null
  const paper = primaryPaperId ? ctx.paperById.get(primaryPaperId) ?? null : null
  const yearMonthPaperRows = (ctx.provenanceByQuestion.get(question.id) ?? []).sort(
    (a, b) => b.year - a.year || b.month - a.month || a.examName.localeCompare(b.examName)
  )

  return {
    ...question,
    examId: question.examId ?? examIds[0] ?? null,
    paperId: primaryPaperId,
    examIds,
    paperIds,
    topicName,
    paperSlug: paper?.slug ?? null,
    paperName: paper?.name ?? null,
    exams: linkedExams,
    examNames: linkedExams.map((e) => e.name),
    yearMonthPaperRows,
    options,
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

    const ctx = await loadExamContext(topics)
    const topicMap = new Map(topics.map((t) => [t.id, t]))
    const optionsByQuestion = new Map()
    for (const opt of options) {
      const list = optionsByQuestion.get(opt.questionId) ?? []
      list.push(opt)
      optionsByQuestion.set(opt.questionId, list)
    }

    const enrichedAll = questions.map((q) =>
      buildQuestionResponse(q, ctx, topicMap.get(q.topicId)?.name ?? q.topicId)
    )

    const filteredAll = enrichedAll.filter((q) => {
      if (topicId && q.topicId !== topicId) return false
      if (
        examId &&
        q.examId !== examId &&
        !q.examIds.includes(examId) &&
        !q.exams.some((e) => e.id === examId || e.slug === examId)
      ) {
        return false
      }
      if (
        paperId &&
        q.paperId !== paperId &&
        !q.paperIds.includes(paperId) &&
        q.paperSlug !== paperId
      ) {
        return false
      }
      if (status && ALLOWED_STATUS.has(status) && q.status !== status) return false
      if (search) {
        const tName = String(q.topicName ?? '').toLowerCase()
        const eNames = q.examNames.join(' ').toLowerCase()
        const pName = String(q.paperName ?? '').toLowerCase()
        const qText = String(q.text ?? '').toLowerCase()
        const sCode = String(q.sourceCode ?? '').toLowerCase()
        if (
          !qText.includes(search) &&
          !tName.includes(search) &&
          !eNames.includes(search) &&
          !pName.includes(search) &&
          !sCode.includes(search) &&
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

    res.json({ questions: paged, topics, exams: ctx.exams, papers: ctx.papers, total, page, limit })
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
    const parsedProvenance = readProvenanceRows(body)

    if (parsedProvenance.error) {
      errors.yearMonthPaperRows = parsedProvenance.error
    }

    if (data.type && data.type !== 'NUMERICAL') {
      if (options.length < 2) {
        errors.options = 'Provide at least 2 non-empty options.'
      } else if (!options.some((o) => o.isCorrect)) {
        errors.options = 'Mark at least one option as the correct answer.'
      } else if (data.type === 'SINGLE_CHOICE' && options.filter((o) => o.isCorrect).length !== 1) {
        errors.options = 'Single choice needs exactly one correct option.'
      }
    }

    if (Object.keys(errors).length) {
      return res.status(400).json({
        error: Object.values(errors).join(' '),
        errors,
      })
    }

    const parsedLinks = readLinks(body)
    const hasLinkArrays = parsedLinks.hasExamIds || parsedLinks.hasPaperIds

    let resolvedLinks = null
    if (hasLinkArrays) {
      resolvedLinks = await resolveLinks(parsedLinks)
      if (resolvedLinks.error) {
        return res.status(400).json({
          error: resolvedLinks.error,
          errors: { paperId: resolvedLinks.error },
        })
      }
      data.examId = resolvedLinks.examIds[0] ?? null
      data.paperId = resolvedLinks.paperIds[0] ?? null
    } else {
      const linkErr = await checkExamPaper(data)
      if (linkErr) {
        return res.status(400).json({ error: linkErr, errors: { paperId: linkErr } })
      }
      resolvedLinks = {
        examIds: data.examId ? [data.examId] : [],
        paperIds: data.paperId ? [data.paperId] : [],
      }
    }

    const allTopics = await P.Topic.all()
    const ctx = await loadExamContext(allTopics)

    const resolvedProvenance = await resolveProvenanceRows(
      parsedProvenance.rows,
      ctx.paperById,
      ctx.examById
    )
    if (resolvedProvenance.error) {
      return res.status(400).json({
        error: resolvedProvenance.error,
        errors: { yearMonthPaperRows: resolvedProvenance.error },
      })
    }

    const mergedExamIds = [
      ...new Set([
        ...resolvedLinks.examIds,
        ...resolvedProvenance.rows.map((r) => r.examId),
      ]),
    ]
    const mergedPaperIds = [
      ...new Set([
        ...resolvedLinks.paperIds,
        ...resolvedProvenance.rows.map((r) => r.paperId).filter(Boolean),
      ]),
    ]

    if (!data.examId) data.examId = mergedExamIds[0] ?? null
    if (!data.paperId) data.paperId = mergedPaperIds[0] ?? null

    const topic = allTopics.find((t) => t.id === data.topicId) ?? (await P.Topic.where({ id: data.topicId }).first())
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

    await syncLinks(questionId, mergedExamIds, mergedPaperIds)
    if (parsedProvenance.hasRows) {
      await syncProvenanceRows(questionId, resolvedProvenance.rows)
    }

    for (const opt of options) {
      await P.QuestionOption.create({
        id: opt.id,
        questionId,
        text: opt.text,
        isCorrect: opt.isCorrect,
        position: opt.position,
      })
    }

    const nextCtx = await loadExamContext(allTopics)
    const fresh = (await P.Question.where({ id: questionId }).first()) ?? created

    res.status(201).json({
      question: buildQuestionResponse(fresh, nextCtx, topic.name, options),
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
    if (body.updatedAt && toTime(existing.updatedAt) !== toTime(body.updatedAt)) {
      return res.status(409).json({
        error: 'This question was changed by someone else. Reload it and try again.',
      })
    }

    const { data, errors } = validateQuestionPayload(body, { partial: true, existing })
    const finalType = data.type ?? normalizeQuestionType(existing.type, 'SINGLE_CHOICE')
    const parsedProvenance = readProvenanceRows(body)

    if (parsedProvenance.error) {
      errors.yearMonthPaperRows = parsedProvenance.error
    }

    let nextOptions = null
    if (finalType === 'NUMERICAL') {
      nextOptions = []
    } else if (body.options !== undefined || normalizeQuestionType(existing.type, 'SINGLE_CHOICE') === 'NUMERICAL') {
      nextOptions = normalizeOptions(body.options ?? [], finalType)
      if (nextOptions.length < 2) {
        errors.options = 'Provide at least 2 non-empty options.'
      } else if (!nextOptions.some((o) => o.isCorrect)) {
        errors.options = 'Mark at least one option as the correct answer.'
      } else if (finalType === 'SINGLE_CHOICE' && nextOptions.filter((o) => o.isCorrect).length !== 1) {
        errors.options = 'Single choice needs exactly one correct option.'
      }
    }

    if (Object.keys(errors).length) {
      return res.status(400).json({
        error: Object.values(errors).join(' '),
        errors,
      })
    }

    const allTopics = await P.Topic.all()
    const currentCtx = await loadExamContext(allTopics)

    const resolvedProvenance = await resolveProvenanceRows(
      parsedProvenance.rows,
      currentCtx.paperById,
      currentCtx.examById
    )
    if (resolvedProvenance.error) {
      return res.status(400).json({
        error: resolvedProvenance.error,
        errors: { yearMonthPaperRows: resolvedProvenance.error },
      })
    }

    const parsedLinks = readLinks(body)
    const shouldSyncLinks =
      parsedLinks.hasExamIds || parsedLinks.hasPaperIds || parsedProvenance.hasRows

    let resolvedLinks = null
    if (shouldSyncLinks) {
      const baseExamIds = parsedLinks.hasExamIds
        ? parsedLinks.examIds
        : currentCtx.getExamIdsForQuestion(existing)
      const basePaperIds = parsedLinks.hasPaperIds
        ? parsedLinks.paperIds
        : currentCtx.getPaperIdsForQuestion(existing)

      resolvedLinks = await resolveLinks({
        examIds: [
          ...baseExamIds,
          ...(parsedProvenance.hasRows ? resolvedProvenance.rows.map((r) => r.examId) : []),
        ],
        paperIds: [
          ...basePaperIds,
          ...(parsedProvenance.hasRows
            ? resolvedProvenance.rows.map((r) => r.paperId).filter(Boolean)
            : []),
        ],
      })
      if (resolvedLinks.error) {
        return res.status(400).json({
          error: resolvedLinks.error,
          errors: { paperId: resolvedLinks.error },
        })
      }

      if (parsedLinks.hasExamIds || parsedLinks.hasPaperIds) {
        data.examId = resolvedLinks.examIds[0] ?? null
        data.paperId = resolvedLinks.paperIds[0] ?? null
      }
    } else {
      const linkErr = await checkExamPaper(data)
      if (linkErr) {
        return res.status(400).json({ error: linkErr, errors: { paperId: linkErr } })
      }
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

    if (shouldSyncLinks && resolvedLinks) {
      await syncLinks(existing.id, resolvedLinks.examIds, resolvedLinks.paperIds)
    }
    if (parsedProvenance.hasRows) {
      await syncProvenanceRows(existing.id, resolvedProvenance.rows)
    }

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
    const [topicRecord, nextCtx, freshQuestion] = await Promise.all([
      P.Topic.where({ id: effectiveTopicId }).first(),
      loadExamContext(allTopics),
      P.Question.where({ id: existing.id }).first(),
    ])
    const mergedQuestion = freshQuestion ?? updated ?? { ...existing, ...data }

    res.json({
      question: buildQuestionResponse(
        mergedQuestion,
        nextCtx,
        topicRecord?.name ?? effectiveTopicId,
        finalOptions
      ),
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

    await syncProvenanceRows(existing.id, [])
    await syncLinks(existing.id, [], [])

    const testLinks = await P.TestQuestion.where({ questionId: existing.id }).all()
    for (const link of testLinks) {
      await P.TestQuestion.where({ testId: link.testId, questionId: link.questionId }).delete()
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