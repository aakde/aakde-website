import { Router } from 'express'
import rateLimit from 'express-rate-limit'
import multer from 'multer'
import { randomUUID } from 'node:crypto'
import { db } from '../db.js'
import { requireAuth, requireRole } from '../middleware/auth.js'
import { sendMail } from '../lib/mailer.js'
import { utcText } from '../lib/time.js'

const router = Router()
const P = db.orm.public
const staff = requireRole('STAFF', 'ADMIN')
const clean = (v, max) => String(v ?? '').trim().slice(0, max)
const oneLine = (v) => v.replace(/[\r\n]+/g, ' ')
const newestFirst = (q) => q.orderBy((j) => j.createdAt.desc()).all()

function readJob(body = {}) {
  const data = {
    title: clean(body.title, 120),
    type: clean(body.type, 40) || 'Internship',
    location: clean(body.location, 100) || null,
    description: clean(body.description, 5000),
    requirements: clean(body.requirements, 5000) || null,
    isOpen: body.isOpen !== false,
  }
  const error = !data.title || !data.description ? 'Title and description are required.' : null
  return { data, error }
}

router.get('/careers', async (_req, res) => {
  res.json(await newestFirst(P.JobPosting.where({ isOpen: true })))
})

router.get('/careers/applied', requireAuth, async (req, res) => {
  const rows = await P.JobApplication.where({ userId: req.user.id }).all()
  res.json(rows.map((r) => r.jobId))
})

router.get('/admin/careers', staff, async (_req, res) => {
  res.json(await newestFirst(P.JobPosting))
})

router.post('/admin/careers', staff, async (req, res) => {
  const { data, error } = readJob(req.body)
  if (error) return res.status(400).json({ error })
  const job = await P.JobPosting.create({ id: randomUUID(), ...data, updatedAt: utcText() })
  res.status(201).json(job)
})

router.patch('/admin/careers/:id', staff, async (req, res) => {
  const { data, error } = readJob(req.body)
  if (error) return res.status(400).json({ error })
  const found = await P.JobPosting.where({ id: req.params.id }).first()
  if (!found) return res.status(404).json({ error: 'Position not found.' })
  await P.JobPosting.where({ id: found.id }).update({ ...data, updatedAt: utcText() })
  res.json({ ok: true })
})

router.delete('/admin/careers/:id', staff, async (req, res) => {
  const found = await P.JobPosting.where({ id: req.params.id }).first()
  if (!found) return res.status(404).json({ error: 'Position not found.' })
  await P.JobPosting.where({ id: found.id }).delete()
  res.json({ ok: true })
})

const limiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 5,
  message: { error: 'Too many applications. Please try again later.' },
})
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 2 * 1024 * 1024, files: 1 } }).single('resume')
const readUpload = (req, res, next) =>
  upload(req, res, (err) => (err ? res.status(400).json({ error: 'Upload one PDF under 2 MB.' }) : next()))

router.post('/careers/:id/apply', requireAuth, limiter, readUpload, async (req, res) => {
  const job = await P.JobPosting.where({ id: req.params.id }).first()
  if (!job?.isOpen) return res.status(404).json({ error: 'This position is closed.' })

  const name = oneLine(clean(req.body?.name, 100))
  const email = String(req.user.email).toLowerCase()
  const phone = clean(req.body?.phone, 20)
  const message = clean(req.body?.message, 2000)
  const file = req.file

  if (name.length < 2) return res.status(400).json({ error: 'Enter your name.' })
  if (!file || file.buffer.subarray(0, 4).toString() !== '%PDF') {
    return res.status(400).json({ error: 'Attach your resume as a PDF.' })
  }

  const id = randomUUID()
  try {
    await P.JobApplication.create({ id, jobId: job.id, userId: req.user.id })
  } catch (err) {
    if (/unique|duplicate/i.test(String(err?.message))) {
      return res.status(409).json({ error: 'You have already applied for this position.' })
    }
    throw err
  }

  try {
    await sendMail({
      to: process.env.ENQUIRY_NOTIFY_TO || 'contact@aakde.com',
      replyTo: email,
      subject: `Job application: ${oneLine(job.title)} (${name})`,
      text: `Position: ${job.title}\nName: ${name}\nEmail: ${email}\nPhone: ${phone || '-'}\n\n${message}`,
      attachments: [{ filename: 'resume.pdf', content: file.buffer, contentType: 'application/pdf' }],
    })
  } catch (err) {
    console.error('Application email failed:', err)
    await P.JobApplication.where({ id }).delete()
    return res.status(502).json({ error: 'Could not send your application. Please try again.' })
  }
  res.status(201).json({ ok: true })
})

export default router