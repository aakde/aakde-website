import nodemailer from 'nodemailer'

const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST,
  port: Number(process.env.SMTP_PORT ?? 587),
  secure: String(process.env.SMTP_SECURE ?? 'false') === 'true',
  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
  },
})

export async function sendMail({ to, subject, text, html, replyTo,attachments, from: fromOverride }) {
  const from = fromOverride || process.env.MAIL_FROM || process.env.SMTP_USER
  if (!from || !process.env.SMTP_HOST) {
    throw new Error('Email transport is not configured (SMTP_HOST / MAIL_FROM missing).')
  }
  await transporter.sendMail({ from, to, subject, text, html,attachments, ...(replyTo && { replyTo }) })
}