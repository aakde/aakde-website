import { Router } from 'express'
import rateLimit from 'express-rate-limit'
import { randomUUID } from 'node:crypto'
import { db } from '../db.js'
import { requireRole } from '../middleware/auth.js'

const router = Router()
const P = db.orm.public

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const TOPICS = { general: 'GENERAL', ojt: 'OJT', corporate: 'CORPORATE', program: 'PROGRAM', consulting: 'CONSULTING', support: 'SUPPORT' }
const STATUSES = ['NEW', 'READ', 'REPLIED']
const clean = (value, max) => String(value ?? '').trim().slice(0, max)

// A visitor can send a few messages an hour, so the form cannot be used to flood the inbox
const limiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many messages from this connection. Please try again later.' },
})

function validate(body) {
  const name = clean(body.name, 100)
  const email = clean(body.email, 254).toLowerCase()
  const phone = clean(body.mobile ?? body.phone, 20)
  const subject = clean(body.subject, 150)
  const program = clean(body.program, 120)
  const topic = TOPICS[clean(body.topic, 20).toLowerCase()] ?? 'GENERAL'
  const message = String(body.message ?? '').trim()

  const errors = {}
  if (name.length < 2) errors.name = 'Enter your name.'
  if (!EMAIL.test(email)) errors.email = 'Enter a valid email address.'
  if (phone && !/^[0-9+\-\s]{7,15}$/.test(phone)) errors.mobile = 'Enter a valid mobile number.'
  if (message.length < 10) errors.message = 'Write at least 10 characters.'
  else if (message.length > 3000) errors.message = 'Please keep the message under 3000 characters.'

  return { values: { name, email, phone, subject, program, topic, message }, errors }
}

// POST /api/enquiries  { name, email, mobile?, subject?, message, topic?, program? }
router.post('/enquiries', limiter, async (req, res) => {
  const { values, errors } = validate(req.body ?? {})
  if (Object.keys(errors).length) return res.status(400).json({ errors })

  await P.ContactMessage.create({
    id: randomUUID(),
    name: values.name,
    email: values.email,
    ...(values.phone && { phone: values.phone }),
    ...(values.subject && { subject: values.subject }),
    message: values.message,
    topic: values.topic,
    ...(values.program && { program: values.program }),
  })
  res.status(201).json({ ok: true })
})

// GET /api/admin/enquiries?status=NEW  -> newest first, staff and admins only
router.get('/admin/enquiries', requireRole('STAFF', 'ADMIN'), async (req, res) => {
  const status = STATUSES.includes(req.query.status) ? req.query.status : null
  const source = status ? P.ContactMessage.where({ status }) : P.ContactMessage
  const rows = await source.orderBy((m) => m.createdAt.desc()).limit(200).all()
  res.json(rows)
})

// PATCH /api/admin/enquiries/:id  { status: 'READ' | 'REPLIED' | 'NEW' }
router.patch('/admin/enquiries/:id', requireRole('STAFF', 'ADMIN'), async (req, res) => {
  const status = String(req.body?.status ?? '')
  if (!STATUSES.includes(status)) return res.status(400).json({ error: 'Status must be NEW, READ or REPLIED.' })

  const existing = await P.ContactMessage.where({ id: req.params.id }).first()
  if (!existing) return res.status(404).json({ error: 'Enquiry not found.' })

  await P.ContactMessage.where({ id: existing.id }).update({ status })
  res.json({ ok: true })
})

export default router