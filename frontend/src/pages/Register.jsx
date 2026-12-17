import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import AuthLayout from '../components/AuthLayout'
import Field from '../components/Field'
import useForm from '../hooks/useForm'
import { api } from '../lib/api'
import { signIn } from '../lib/access'

const empty = { name: '', email: '', password: '', confirm: '' }

function validate(f) {
  const e = {}
  if (!f.name.trim()) e.name = 'Enter your name.'
  if (!/^\S+@\S+\.\S+$/.test(f.email)) e.email = 'Enter a valid email address.'
  if (f.password.length < 8) e.password = 'Use at least 8 characters.'
  if (f.confirm !== f.password) e.confirm = 'Passwords do not match.'
  return e
}

export default function Register() {
  const navigate = useNavigate()
  const { state } = useLocation()

  const [pendingEmail, setPendingEmail] = useState('')
  const [otp, setOtp] = useState('')
  const [otpError, setOtpError] = useState('')
  const [otpInfo, setOtpInfo] = useState('')
  const [verifying, setVerifying] = useState(false)
  const [resending, setResending] = useState(false)
  const [cooldown, setCooldown] = useState(0)

  useEffect(() => {
    if (cooldown <= 0) return
    const timer = setInterval(() => setCooldown((c) => Math.max(0, c - 1)), 1000)
    return () => clearInterval(timer)
  }, [cooldown])

  const { submit, props, loading, formError } = useForm(empty, validate, async (f) => {
    const res = await api('/auth/register', {
      method: 'POST',
      body: { name: f.name, email: f.email, password: f.password },
    })

    if (res?.requiresVerification) {
      setPendingEmail(res.email || f.email.trim().toLowerCase())
      setOtp('')
      setOtpError('')
      setOtpInfo(`We sent a 6-digit verification code to ${res.email || f.email}.`)
      setCooldown(30)
      return
    }

    if (res?.user) {
      signIn(res.user)
      navigate(state?.from ?? '/', { replace: true })
    }
  })

  const handleVerifyOtp = async (e) => {
    e.preventDefault()
    setOtpError('')
    setOtpInfo('')
    if (!/^\d{6}$/.test(otp.trim())) {
      setOtpError('Enter the 6-digit code sent to your email.')
      return
    }
    setVerifying(true)
    try {
      const { user } = await api('/auth/verify-otp', {
        method: 'POST',
        body: { email: pendingEmail, otp: otp.trim() },
      })
      signIn(user)
      navigate(state?.from ?? '/', { replace: true })
    } catch (err) {
      setOtpError(err?.payload?.error || err?.message || 'Could not verify code.')
    } finally {
      setVerifying(false)
    }
  }

  const handleResendOtp = async () => {
    if (cooldown > 0 || resending) return
    setOtpError('')
    setOtpInfo('')
    setResending(true)
    try {
      await api('/auth/resend-otp', {
        method: 'POST',
        body: { email: pendingEmail },
      })
      setCooldown(30)
      setOtpInfo('A new verification code has been sent.')
    } catch (err) {
      setOtpError(err?.payload?.error || err?.message || 'Could not resend code.')
    } finally {
      setResending(false)
    }
  }

  if (pendingEmail) {
    return (
      <AuthLayout
        title="Verify your email"
        subtitle={`Enter the 6-digit code sent to ${pendingEmail}.`}
        footer={
          <button
            type="button"
            onClick={() => {
              setPendingEmail('')
              setOtp('')
              setOtpError('')
              setOtpInfo('')
            }}
            className="font-semibold text-main hover:underline"
          >
            Use a different email
          </button>
        }
      >
        <form onSubmit={handleVerifyOtp} noValidate className="grid gap-5">
          <div>
            <label htmlFor="otp-code" className="mb-1.5 block text-sm font-medium">
              Verification code
            </label>
            <input
              id="otp-code"
              type="text"
              inputMode="numeric"
              maxLength={6}
              autoComplete="one-time-code"
              value={otp}
              onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
              placeholder="123456"
              className="w-full rounded border border-main/30 bg-paper px-3.5 py-2.5 text-base tracking-[0.25em]"
            />
          </div>
          {otpInfo && <p role="status" className="text-sm text-soft">{otpInfo}</p>}
          {otpError && <p role="alert" className="font-medium text-danger">{otpError}</p>}
          <button type="submit" className="btn btn-primary" disabled={verifying}>
            {verifying ? 'Verifying…' : 'Verify & continue'}
          </button>
          <button
            type="button"
            onClick={handleResendOtp}
            disabled={cooldown > 0 || resending}
            className="btn border border-main/30 text-main hover:bg-main/10 disabled:opacity-50"
          >
            {resending ? 'Sending…' : cooldown > 0 ? `Resend code in ${cooldown}s` : 'Resend code'}
          </button>
        </form>
      </AuthLayout>
    )
  }

  return (
    <AuthLayout
      title="Create your account"
      subtitle="Join AAKDE in a minute."
      footer={<>Already have an account? <Link to="/login" state={state} className="font-semibold text-main hover:underline">Log in</Link></>}
    >
      {state?.reason === 'demo-limit' && (
        <p className="mb-5 text-sm text-soft">You have used your free demo for this exam. Log in or create an account to keep practising.</p>
      )}
      <form onSubmit={submit} noValidate className="grid gap-5">
        <Field label="Name" autoComplete="name" {...props('name')} />
        <Field label="Email" type="email" autoComplete="email" {...props('email')} />
        <Field label="Password" type="password" autoComplete="new-password" {...props('password')} />
        <Field label="Confirm password" type="password" autoComplete="new-password" {...props('confirm')} />
        {formError && <p role="alert" className="font-medium text-danger">{formError}</p>}
        <button type="submit" className="btn btn-primary" disabled={loading}>
          {loading ? 'Creating account…' : 'Create account'}
        </button>
      </form>
    </AuthLayout>
  )
}