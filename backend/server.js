import 'dotenv/config'
import express from 'express'
import cors from 'cors'
import { db } from './db.js'
import examRoutes from './routes/exams.js'
import attemptRoutes from './routes/attempts.js'
import cookieParser from 'cookie-parser'
import { loadUser } from './middleware/auth.js'
import authRoutes from './routes/auth.js'
import enquiryRoutes from './routes/enquiries.js'
import adminQuestionRoutes from './routes/adminQuestions.js'
import growthRoutes from './routes/growth.js'
import rateLimit from 'express-rate-limit'
import helmet from 'helmet'
import { fileURLToPath } from 'node:url'
import careerRoutes from './routes/careers.js'


const app = express()
app.set('trust proxy', 1) // Required behind Render's HTTPS reverse proxy

const allowedOrigins = (process.env.FRONTEND_ORIGIN ?? '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean)

  if (allowedOrigins.length === 0) {
  console.warn('FRONTEND_ORIGIN is not set. Browser requests will be blocked by CORS.')
}

app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }))
app.use(
  cors({
    origin: allowedOrigins,
    credentials: true,
  })
)
app.use(express.json({ limit: '1mb' }))
app.use(cookieParser())
// Login-only e-book
const bookDir = fileURLToPath(new URL('./private/ebooks/scientific-python', import.meta.url))

app.use(
  '/api/ebooks/scientific-python',
  loadUser,
  (req, res, next) => {
    if (!req.user) return res.redirect(`${allowedOrigins[0]}/ebooks/scientific-python`)
    res.removeHeader('Content-Security-Policy') // the book's pages use inline scripts
    res.set('Cache-Control', 'private, no-cache')
    next()
  },
  express.static(bookDir)
)

app.use(
  '/api',
  rateLimit({
    windowMs: 60 * 1000,
    limit: 300,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many requests. Please slow down.' },
  })
)
app.use(loadUser)
app.use('/api/auth', authRoutes)
app.use('/api', enquiryRoutes)
app.use('/api', examRoutes)
app.use('/api', attemptRoutes)
app.use('/api', adminQuestionRoutes)
app.use('/api', growthRoutes)
app.use('/api', careerRoutes)

app.get('/api/health', async (_req, res) => {
  try {
    const exams = await db.orm.public.Exam.all()
    res.json({ ok: true, exams: exams.length })
  } catch (err) {
  console.error(err)
  res.status(500).json({ ok: false })
}
})


app.use((err, _req, res, _next) => {
  console.error(err)
  res.status(500).json({ error: 'Something went wrong' })
})


const port = process.env.PORT ?? 4000
app.listen(port, () => {
  console.log(`API running on port ${port}`)
})