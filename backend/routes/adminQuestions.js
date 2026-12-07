import { Router } from 'express'
import { randomUUID } from 'node:crypto'
import { db } from '../db.js'
import { requireRole } from '../middleware/auth.js'
import { utcText } from '../lib/time.js'

const router = Router()
const P = db.orm.public

const ALLOWED_STATUS = new Set(['DRAFT', 'PUBLISHED', 'ARCHIVED'])
const ALLOWED_TYPES = new Set(['MCQ', 'MSQ', 'NUMERICAL'])
const ALLOWED_DIFFICULTY = new Set(['EASY', 'MEDIUM', 'HARD'])

function normalizeOptions(rawOptions = [], questionType = 'MCQ') {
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

function validateQuestionPayload(body, { partial = false } = {}) {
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

  const nextType = body.type !== undefined ? String(body.type).toUpperCase() : 'MCQ'
  if (!partial || body.type !== undefined) {
    if (!ALLOWED_TYPES.has(nextType)) {
      errors.type = 'Type must be MCQ, MSQ, or NUMERICAL.'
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
    const status = String(body.status ?? 'PUBLISHED').toUpperCase()
    if (!ALLOWED_STATUS.has(status)) {
      errors.status = 'Status must be DRAFT, PUBLISHED, or ARCHIVED.'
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

  const effectiveType = data.type ?? nextType
  if (effectiveType === 'NUMERICAL') {
    if (!partial || body.numericAnswer !== undefined) {
      const num = Number(body.numericAnswer)
      if (body.numericAnswer === '' || body.numericAnswer === null || body.numericAnswer === undefined || Number.isNaN(num)) {
        errors.numericAnswer = 'Numeric answer is required for NUMERICAL questions.'
      } else {
        data.numericAnswer = num
      }
    }
    if (body.numericTolerance !== undefined && body.numericTolerance !== '') {
      const tol = Number(body.numericTolerance)
      if (Number.isNaN(tol) || tol < 0) {
        errors.numericTolerance = 'Tolerance must be a non-negative number.'
      } else {
        data.numericTolerance = tol
      }
    } else if (!partial) {
      data.numericTolerance = 0
    }
    if (!partial) {
      data.numericAnswer = data.numericAnswer ?? null
    }
  } else if (!partial) {
    data.numericAnswer = null
    data.numericTolerance = null
  }

  return { data, errors }
}

// GET /api/admin/questions -> list questions, topics, and options
router.get('/admin/questions', requireRole('STAFF', 'ADMIN'), async (req, res) => {
  try {
    const search = String(req.query.q ?? '').trim().toLowerCase()
    const topicId = String(req.query.topicId ?? '').trim()
    const status = String(req.query.status ?? '').trim().toUpperCase()

    const [questions, topics, options] = await Promise.all([
      P.Question.orderBy((q) => q.createdAt.desc()).all(),
      P.Topic.orderBy((t) => t.name.asc()).all(),
      P.QuestionOption.orderBy((o) => o.position.asc()).all(),
    ])

    const topicMap = new Map(topics.map((t) => [t.id, t]))
    const optionsByQuestion = new Map()
    for (const opt of options) {
      const list = optionsByQuestion.get(opt.questionId) ?? []
      list.push(opt)
      optionsByQuestion.set(opt.questionId, list)
    }

    const filtered = questions
      .filter((q) => {
        if (topicId && q.topicId !== topicId) return false
        if (status && ALLOWED_STATUS.has(status) && q.status !== status) return false
        if (search) {
          const tName = topicMap.get(q.topicId)?.name?.toLowerCase() ?? ''
          const qText = String(q.text ?? '').toLowerCase()
          if (!qText.includes(search) && !tName.includes(search) && !q.id.toLowerCase().includes(search)) {
            return false
          }
        }
        return true
      })
      .slice(0, 200)
      .map((q) => ({
        ...q,
        topicName: topicMap.get(q.topicId)?.name ?? q.topicId,
        options: optionsByQuestion.get(q.id) ?? [],
      }))

    res.json({ questions: filtered, topics })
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

    if (data.type !== 'NUMERICAL') {
      if (options.length < 2) {
        errors.options = 'Provide at least 2 non-empty options.'
      } else if (!options.some((o) => o.isCorrect)) {
        errors.options = 'Mark at least one option as the correct answer.'
      }
    }

    if (Object.keys(errors).length) {
      return res.status(400).json({ errors })
    }

    const topic = await P.Topic.where({ id: data.topicId }).first()
    if (!topic) {
      return res.status(400).json({ errors: { topicId: 'Selected topic does not exist.' } })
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

    res.status(201).json({
      question: {
        ...created,
        topicName: topic.name,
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
    const { data, errors } = validateQuestionPayload(body, { partial: true })
    const finalType = data.type ?? existing.type

    let nextOptions = null
    if (body.options !== undefined || finalType === 'NUMERICAL') {
      nextOptions = normalizeOptions(body.options ?? [], finalType)
      if (finalType !== 'NUMERICAL') {
        if (nextOptions.length < 2) {
          errors.options = 'Provide at least 2 non-empty options.'
        } else if (!nextOptions.some((o) => o.isCorrect)) {
          errors.options = 'Mark at least one option as the correct answer.'
        }
      }
    }

    if (Object.keys(errors).length) {
      return res.status(400).json({ errors })
    }

    if (data.topicId) {
      const topic = await P.Topic.where({ id: data.topicId }).first()
      if (!topic) {
        return res.status(400).json({ errors: { topicId: 'Selected topic does not exist.' } })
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

    const finalOptions = await P.QuestionOption.where({ questionId: existing.id })
      .orderBy((o) => o.position.asc())
      .all()

    res.json({
      question: {
        ...(updated ?? { ...existing, ...data }),
        options: finalOptions,
      },
    })
  } catch (err) {
    console.error('PATCH /api/admin/questions/:id error:', err)
    res.status(500).json({ error: 'Failed to update question' })
  }
})

// DELETE /api/admin/questions/:id -> delete if unreferenced by attempts, or archive if used in attempts
router.delete('/admin/questions/:id', requireRole('STAFF', 'ADMIN'), async (req, res) => {
  try {
    const existing = await P.Question.where({ id: req.params.id }).first()
    if (!existing) {
      return res.status(404).json({ error: 'Question not found.' })
    }

    const usedInAttempt = await P.AttemptItem.where({ questionId: existing.id }).first()
    if (usedInAttempt) {
      await P.Question.where({ id: existing.id }).update({
        status: 'ARCHIVED',
        updatedAt: utcText(),
      })
      return res.json({
        ok: true,
        archived: true,
        message: 'Question is part of student attempts, so it was archived instead of deleted.',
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