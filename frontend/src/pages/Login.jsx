import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import AuthLayout from '../components/AuthLayout'
import { api } from '../lib/api'
import { signIn } from '../lib/access'
import { afterAuthPath } from '../lib/redirect'

const EMAIL = /^\S+@\S+\.\S+$/
const inputClass =
  'w-full rounded border border-main/30 bg-paper px-3.5 py-2.5 text-base text-slate-900 placeholder:text-slate-400'

export default function Login() {
  const navigate = useNavigate()
  const { state } = useLocation()

  const [step, setStep] = useState('email') // 'email' | 'code'
  const [email, setEmail] = useState('')
  const [otp, setOtp] = useState('')
  const [info, setInfo] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [cooldown, setCooldown] = useState(0)

  useEffect(() => {
    if (cooldown <= 0) return
    const t = setInterval(() => setCooldown((c) => Math.max(0, c - 1)), 1000)
    return () => clearInterval(t)
  }, [cooldown])

  const sendCode = async () => {
    setError('')
    setInfo('')
    const trimmed = email.trim().toLowerCase()
    if (!EMAIL.test(trimmed)) {
      setError('Enter a valid email address.')
      return
    }
    setBusy(true)
    try {
      const res = await api('/auth/login-otp/request', { method: 'POST', body: { email: trimmed } })
      setEmail(trimmed)
      setOtp('')
      setInfo(res?.message || 'If an account exists for that email, a login code has been sent.')
      setCooldown(30)
      setStep('code')
    } catch (err) {
      setError(err?.payload?.error || err?.message || 'Could not send the code.')
    } finally {
      setBusy(false)
    }
  }

  const verifyCode = async (e) => {
    e.preventDefault()
    setError('')
    if (!/^\d{6}$/.test(otp.trim())) {
      setError('Enter the 6-digit code.')
      return
    }
    setBusy(true)
    try {
      const { user } = await api('/auth/login-otp/verify', {
        method: 'POST',
        body: { email, otp: otp.trim() },
      })
      signIn(user)
      navigate(afterAuthPath(state, user), { replace: true })
    } catch (err) {
      setError(err?.payload?.error || err?.message || 'Could not verify code.')
    } finally {
      setBusy(false)
    }
  }

  const demoNote = state?.reason === 'demo-limit' && (
    <p className="mb-5 text-sm text-soft">
      You have used your free demo for this exam. Log in or create an account to keep practising.
    </p>
  )

  const enquiryNote = state?.reason === 'enquiry-login' && (
    <p className="mb-5 text-sm text-soft">Please log in to send us an enquiry.</p>
  )

  if (step === 'code') {
    return (
      <AuthLayout
        title="Enter your code"
        subtitle={`Enter the 6-digit code sent to ${email}.`}
        footer={
          <button
            type="button"
            onClick={() => { setStep('email'); setError(''); setInfo('') }}
            className="font-semibold text-main hover:underline"
          >
            Use a different email
          </button>
        }
      >
        <form onSubmit={verifyCode} noValidate className="grid gap-5">
          <input
            aria-label="Login code"
            inputMode="numeric"
            autoComplete="one-time-code"
            placeholder="123456"
            value={otp}
            onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
            className={`${inputClass} tracking-[0.25em]`}
          />
          {info && <p role="status" className="text-sm text-soft">{info}</p>}
          {error && <p role="alert" className="font-medium text-danger">{error}</p>}
          <button type="submit" className="btn btn-primary" disabled={busy}>
            {busy ? 'Verifying…' : 'Log in'}
          </button>
          <button
            type="button"
            onClick={sendCode}
            disabled={busy || cooldown > 0}
            className="text-sm text-soft hover:underline disabled:opacity-50"
          >
            {cooldown > 0 ? `Resend code in ${cooldown}s` : 'Resend code'}
          </button>
        </form>
      </AuthLayout>
    )
  }

  return (
    <AuthLayout
      title="Welcome back"
      subtitle="Enter your email and we will send you a 6-digit login code."
      footer={<>New to AAKDE? <Link to="/register" state={state} className="font-semibold text-main hover:underline">Create an account</Link></>}
    >
      {demoNote}
      {enquiryNote}
      <form onSubmit={(e) => { e.preventDefault(); sendCode() }} noValidate className="grid gap-5">
        <div>
          <label htmlFor="login-email" className="mb-1.5 block text-sm font-medium">Email</label>
          <input
            id="login-email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className={inputClass}
          />
        </div>
        {error && <p role="alert" className="font-medium text-danger">{error}</p>}
        <button type="submit" className="btn btn-primary" disabled={busy}>
          {busy ? 'Sending code…' : 'Send login code'}
        </button>
      </form>
    </AuthLayout>
  )
}