import { Router } from 'express'
import rateLimit from 'express-rate-limit'
import { randomUUID } from 'node:crypto'
import { db } from '../db.js'
import { dummyHash, hashPassword, verifyPassword } from '../lib/password.js'
import { COOKIE, cookieOptions, createSession, destroySession, publicUser } from '../lib/session.js'
import { toTime, utcText } from '../lib/time.js'
import { generateOtp, hashOtp, verifyOtpHash, otpExpiryIso } from '../lib/otp.js'
import { sendMail } from '../lib/mailer.js'

const router = Router()
const P = db.orm.public

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many attempts. Please try again in a few minutes.' },
})

const otpSendLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many code requests. Please wait a few minutes and try again.' },
})

const otpVerifyLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many invalid code attempts. Please try again later.' },
})

const loginOtpVerifyLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => clean(req.body?.email).toLowerCase() || 'none',
  message: { error: 'Too many invalid code attempts. Please try again later.' },
})

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const clean = (value) => String(value ?? '').trim()

function toDbTimestamp(input = Date.now()) {
  const ms = input instanceof Date ? input.getTime() : typeof input === 'string' ? Date.parse(input) : input
  const safeMs = Number.isFinite(ms) ? ms : Date.now()
  if (typeof utcText === 'function') {
    const formatted = utcText(new Date(safeMs))
    if (typeof formatted === 'string' && formatted.length > 0) return formatted
  }
  return new Date(safeMs).toISOString()
}


function validateRegister(body) {
  const name = clean(body.name)
  const email = clean(body.email).toLowerCase()
  const phone = clean(body.phone)
  const password = String(body.password ?? '')
  const errors = {}
  if (name.length < 2 || name.length > 100) errors.name = 'Enter your name.'
  if (!EMAIL.test(email) || email.length > 254) errors.email = 'Enter a valid email address.'
  if (phone && !/^[0-9+\-\s]{7,15}$/.test(phone)) errors.phone = 'Enter a valid mobile number.'
  if (password.length < 8) errors.password = 'Use at least 8 characters.'
  else if (password.length > 128) errors.password = 'Use at most 128 characters.'
  return { values: { name, email, phone, password }, errors }
}

const startSession = async (res, user, req) => {
  const token = await createSession(user.id, req.get('user-agent'))
  res.cookie(COOKIE, token, cookieOptions())
}

async function issueTokenOtp({ userId, email, type, subject, heading, bodyLine }) {
  const otp = generateOtp()
  const nowMs = Date.now()
  const nowStr = toDbTimestamp(nowMs)
  const expiryRaw = typeof otpExpiryIso === 'function' ? otpExpiryIso(10) : nowMs + 10 * 60 * 1000
  const expiresAtStr = toDbTimestamp(expiryRaw)

  const existingUnused = await P.VerificationToken.where({ userId, type, usedAt: null }).all()
  for (const row of existingUnused) {
    await P.VerificationToken.where({ id: row.id }).update({ usedAt: nowStr })
  }

  await P.VerificationToken.create({
    id: randomUUID(),
    userId,
    type,
    tokenHash: hashOtp(otp),
    expiresAt: expiresAtStr,
  })

  await sendMail({
    to: email,
    subject,
    text: `${heading}\n\n${bodyLine}: ${otp}\n\nThis code expires in 10 minutes. If you did not request this, ignore this email.`,
  })
}

async function consumeTokenOtp({ userId, type, otp }) {
  const nowMs = Date.now()
  const nowStr = toDbTimestamp(nowMs)
  const candidates = await P.VerificationToken.where({ userId, type, usedAt: null }).all()
  const validRows = candidates
  .filter((row) => toTime(row.expiresAt) > nowMs)
  .sort((a, b) => toTime(b.createdAt) - toTime(a.createdAt))

  const tokenRow = validRows[0]
  if (!tokenRow || !verifyOtpHash(otp, tokenRow.tokenHash)) {
    return { ok: false, error: 'Invalid or expired verification code.' }
  }

  await P.VerificationToken.where({ id: tokenRow.id }).update({ usedAt: nowStr })
  return { ok: true }
}

// POST /api/auth/register  { name, email, password, phone? }
router.post('/register', authLimiter, async (req, res) => {
  const { values, errors } = validateRegister(req.body ?? {})
  if (Object.keys(errors).length) return res.status(400).json({ errors })

  const taken = { errors: { email: 'An account with this email already exists.' } }
  if (await P.User.where({ email: values.email }).first()) return res.status(409).json(taken)

  let user
  try {
    user = await P.User.create({
      id: randomUUID(),
      email: values.email,
      name: values.name,
      ...(values.phone && { phone: values.phone }),
      passwordHash: await hashPassword(values.password),
      emailVerifiedAt: null,
      updatedAt: toDbTimestamp(Date.now()),
    })
  } catch (err) {
    if (/unique|duplicate/i.test(String(err?.message))) return res.status(409).json(taken)
    throw err
  }

  try {
    await issueTokenOtp({
      userId: user.id,
      email: user.email,
      type: 'EMAIL_VERIFY',
      subject: 'Your AAKDE verification code',
      heading: 'Verify your AAKDE account',
      bodyLine: 'Your 6-digit email verification code is',
    })
  } catch (err) {
    console.error('Failed to send EMAIL_VERIFY OTP:', err)
    return res.status(502).json({
      error: 'Account created, but we could not send the verification email. Please try resending the code.',
    })
  }

  return res.status(201).json({
    requiresVerification: true,
    email: user.email,
    user: publicUser(user),
  })
})

// POST /api/auth/verify-otp  { email, otp }
router.post('/verify-otp', otpVerifyLimiter, async (req, res) => {
  const email = clean(req.body?.email).toLowerCase()
  const code = clean(req.body?.otp)

  if (!EMAIL.test(email) || !/^\d{6}$/.test(code)) {
    return res.status(400).json({ error: 'Enter your email and the 6-digit code.' })
  }

  const user = await P.User.where({ email }).first()
  if (!user) return res.status(400).json({ error: 'Invalid or expired verification code.' })

  const check = await consumeTokenOtp({ userId: user.id, type: 'EMAIL_VERIFY', otp: code })
  if (!check.ok) return res.status(400).json({ error: check.error })

  const verifiedAtStr = toDbTimestamp(Date.now())
  await P.User.where({ id: user.id }).update({
    emailVerifiedAt: verifiedAtStr,
    updatedAt: toDbTimestamp(Date.now()),
  })

  const updatedUser = { ...user, emailVerifiedAt: verifiedAtStr }
  await startSession(res, updatedUser, req)
  return res.json({ user: publicUser(updatedUser) })
})

// POST /api/auth/resend-otp  { email }
router.post('/resend-otp', otpSendLimiter, async (req, res) => {
  const email = clean(req.body?.email).toLowerCase()
  if (!EMAIL.test(email)) return res.status(400).json({ error: 'Enter a valid email address.' })

  const user = await P.User.where({ email }).first()
  if (user && !user.emailVerifiedAt) {
    try {
      await issueTokenOtp({
        userId: user.id,
        email: user.email,
        type: 'EMAIL_VERIFY',
        subject: 'Your AAKDE verification code',
        heading: 'Verify your AAKDE account',
        bodyLine: 'Your new 6-digit sign-up verification code is',
      })
    } catch (err) {
      console.error('Failed to resend EMAIL_VERIFY OTP:', err)
      return res.status(502).json({ error: 'Could not send email right now. Please try again shortly.' })
    }
  }

  return res.json({ ok: true })
})

// POST /api/auth/forgot-password  { email }
router.post('/forgot-password', otpSendLimiter, async (req, res) => {
  const email = clean(req.body?.email).toLowerCase()
  if (!EMAIL.test(email)) {
    return res.status(400).json({ error: 'Enter a valid email address.' })
  }

  const user = await P.User.where({ email }).first()
  if (user) {
    try {
      await issueTokenOtp({
        userId: user.id,
        email: user.email,
        type: 'PASSWORD_RESET',
        subject: 'Reset your AAKDE password',
        heading: 'Password reset request',
        bodyLine: 'Use this 6-digit code to reset your password',
      })
    } catch (err) {
      console.error('Failed to send PASSWORD_RESET OTP:', err)
      return res.status(502).json({ error: 'Could not send reset email right now. Please try again shortly.' })
    }
  }

  return res.json({
    ok: true,
    message: 'If an account exists for that email, a reset code has been sent.',
  })
})

// POST /api/auth/reset-password  { email, otp, newPassword }
router.post('/reset-password', otpVerifyLimiter, async (req, res) => {
  const email = clean(req.body?.email).toLowerCase()
  const code = clean(req.body?.otp)
  const newPassword = String(req.body?.newPassword ?? '')

  if (!EMAIL.test(email) || !/^\d{6}$/.test(code)) {
    return res.status(400).json({ error: 'Enter a valid email and 6-digit code.' })
  }
  if (newPassword.length < 8 || newPassword.length > 128) {
    return res.status(400).json({ error: 'Password must be between 8 and 128 characters.' })
  }

  const user = await P.User.where({ email }).first()
  if (!user) return res.status(400).json({ error: 'Invalid or expired reset code.' })

  const check = await consumeTokenOtp({ userId: user.id, type: 'PASSWORD_RESET', otp: code })
  if (!check.ok) return res.status(400).json({ error: check.error })

  await P.User.where({ id: user.id }).update({
    passwordHash: await hashPassword(newPassword),
    updatedAt: toDbTimestamp(Date.now()),
  })

  return res.json({ ok: true })
})

// POST /api/auth/login  { email, password }
// POST /api/auth/login  { email, password }
router.post('/login', authLimiter, async (req, res) => {
  const email = clean(req.body?.email).toLowerCase()
  const password = String(req.body?.password ?? '')

  const user = email ? await P.User.where({ email }).first() : null
  const passwordOk = password.length <= 128 && (await verifyPassword(password, user?.passwordHash ?? dummyHash))

  if (!user || !passwordOk) return res.status(401).json({ error: 'Wrong email or password.' })
  if (user.status !== 'ACTIVE') return res.status(403).json({ error: 'This account is suspended. Please contact support.' })
  if (!user.emailVerifiedAt) {
    return res.status(403).json({ error: 'Please verify your email first.', requiresVerification: true })
  }

  await startSession(res, user, req)
  res.json({ user: publicUser(user) })
})

// POST /api/auth/login-otp/request  { email }
router.post('/login-otp/request', otpSendLimiter, async (req, res) => {
  const email = clean(req.body?.email).toLowerCase()
  if (!EMAIL.test(email)) return res.status(400).json({ error: 'Enter a valid email address.' })

  const user = await P.User.where({ email }).first()
  if (user && user.status === 'ACTIVE') {
    try {
      await issueTokenOtp({
        userId: user.id,
        email: user.email,
        type: 'LOGIN_OTP',
        subject: 'Your AAKDE login code',
        heading: 'Log in to AAKDE',
        bodyLine: 'Your 6-digit login code is',
      })
    } catch (err) {
      console.error('Failed to send LOGIN_OTP:', err)
      return res.status(502).json({ error: 'Could not send email right now. Please try again shortly.' })
    }
  }

  // Same answer whether or not the account exists
  return res.json({ ok: true, message: 'If an account exists for that email, a login code has been sent.' })
})

// POST /api/auth/login-otp/verify  { email, otp }
router.post('/login-otp/verify', loginOtpVerifyLimiter, async (req, res) => {
  const email = clean(req.body?.email).toLowerCase()
  const code = clean(req.body?.otp)

  if (!EMAIL.test(email) || !/^\d{6}$/.test(code)) {
    return res.status(400).json({ error: 'Enter your email and the 6-digit code.' })
  }

  const user = await P.User.where({ email }).first()
  if (!user) return res.status(400).json({ error: 'Invalid or expired code.' })
  if (user.status !== 'ACTIVE') return res.status(403).json({ error: 'This account is suspended. Please contact support.' })

  const check = await consumeTokenOtp({ userId: user.id, type: 'LOGIN_OTP', otp: code })
  if (!check.ok) return res.status(400).json({ error: 'Invalid or expired code.' })

  let loggedIn = user
  if (!user.emailVerifiedAt) {
    const verifiedAtStr = toDbTimestamp(Date.now())
    await P.User.where({ id: user.id }).update({ emailVerifiedAt: verifiedAtStr, updatedAt: verifiedAtStr })
    loggedIn = { ...user, emailVerifiedAt: verifiedAtStr }
  }

  await startSession(res, loggedIn, req)
  return res.json({ user: publicUser(loggedIn) })
})
// POST /api/auth/logout
router.post('/logout', async (req, res) => {
  await destroySession(req.cookies?.[COOKIE])
  res.clearCookie(COOKIE, { ...cookieOptions(), maxAge: undefined })
  res.json({ ok: true })
})

// GET /api/auth/me
router.get('/me', (req, res) => {
  res.json({ user: req.user ? publicUser(req.user) : null })
})

export default router