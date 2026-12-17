import crypto, { randomInt } from 'node:crypto'

function getPepper() {
  return process.env.OTP_SECRET || process.env.SESSION_SECRET || 'dev-otp-secret'
}

export function generateOtp() {
  return String(randomInt(100000, 1000000))
}

export function hashOtp(otp) {
  return crypto
    .createHash('sha256')
    .update(`${getPepper()}:${String(otp).trim()}`)
    .digest('hex')
}

export function verifyOtpHash(otp, expectedHash) {
  if (!expectedHash) return false
  const actualBuf = Buffer.from(hashOtp(otp), 'hex')
  const expectedBuf = Buffer.from(String(expectedHash), 'hex')
  if (actualBuf.length !== expectedBuf.length) return false
  return crypto.timingSafeEqual(actualBuf, expectedBuf)
}

export function otpExpiryIso(minutes = 10) {
  return new Date(Date.now() + minutes * 60 * 1000).toISOString()
}