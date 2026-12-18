import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import AuthLayout from '../components/AuthLayout'
import Field from '../components/Field'
import useForm from '../hooks/useForm'
import { api } from '../lib/api'
import { signIn } from '../lib/access'

const empty = { email: '', password: '' }

function validate(f) {
  const e = {}
  if (!/^\S+@\S+\.\S+$/.test(f.email)) e.email = 'Enter a valid email address.'
  if (!f.password) e.password = 'Enter your password.'
  return e
}

function redirectAfterAuth(navigate, state, user) {
  const isStaff = ['ADMIN', 'STAFF'].includes(user.role)
  navigate(state?.from ?? (isStaff ? '/admin' : '/'), { replace: true })
}

export default function Login() {
  const navigate = useNavigate()
  const { state } = useLocation()

  // mode: 'login' | 'verify' | 'otp-request' | 'otp-verify' | 'forgot-request' | 'forgot-reset'
  const [mode, setMode] = useState('login')
  const [resetEmail, setResetEmail] = useState('')
  const [otp, setOtp] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [resetMsg, setResetMsg] = useState('')
  const [resetError, setResetError] = useState('')
  const [resetBusy, setResetBusy] = useState(false)

  const sendCode = async (email) => {
    setResetError('')
    setResetMsg('')
    try {
      await api('/auth/resend-otp', { method: 'POST', body: { email } })
      setResetMsg('We sent you a new code.')
    } catch (err) {
      setResetError(err?.payload?.error || err?.message || 'Could not send the code.')
    }
  }

  const handleVerify = async (e) => {
    e.preventDefault()
    setResetError('')
    setResetBusy(true)
    try {
      const { user } = await api('/auth/verify-otp', {
        method: 'POST',
        body: { email: resetEmail, otp },
      })
      signIn(user)
      redirectAfterAuth(navigate, state, user)
    } catch (err) {
      setResetError(err?.payload?.error || err?.message || 'Could not verify code.')
    } finally {
      setResetBusy(false)
    }
  }

  const { submit, props, loading, formError } = useForm(empty, validate, async (f) => {
    try {
      const { user } = await api('/auth/login', {
        method: 'POST',
        body: { email: f.email, password: f.password },
      })
      signIn(user)
      redirectAfterAuth(navigate, state, user)
    } catch (err) {
      const needsVerification =
        err?.payload?.requiresVerification || err?.message === 'Please verify your email first.'
      if (!needsVerification) throw err
      const email = f.email.trim().toLowerCase()
      setResetEmail(email)
      setOtp('')
      setResetError('')
      setResetMsg('')
      setMode('verify')
      await sendCode(email)
    }
  })

  const handleRequestReset = async (e) => {
    e.preventDefault()
    setResetError('')
    setResetMsg('')
    const trimmed = resetEmail.trim().toLowerCase()
    if (!/^\S+@\S+\.\S+$/.test(trimmed)) {
      setResetError('Enter a valid email address.')
      return
    }
    setResetBusy(true)
    try {
      const res = await api('/auth/forgot-password', {
        method: 'POST',
        body: { email: trimmed },
      })
      setResetEmail(trimmed)
      setResetMsg(res?.message || 'If an account exists for that email, a reset code has been sent.')
      setMode('forgot-reset')
    } catch (err) {
      setResetError(err?.payload?.error || err?.message || 'Could not request password reset.')
    } finally {
      setResetBusy(false)
    }
  }

  const handleResetPassword = async (e) => {
    e.preventDefault()
    setResetError('')
    setResetMsg('')
    if (!/^\d{6}$/.test(otp.trim())) {
      setResetError('Enter the 6-digit reset code.')
      return
    }
    if (newPassword.length < 8) {
      setResetError('Use at least 8 characters for your new password.')
      return
    }
    if (newPassword !== confirmPassword) {
      setResetError('Passwords do not match.')
      return
    }
    setResetBusy(true)
    try {
      await api('/auth/reset-password', {
        method: 'POST',
        body: { email: resetEmail, otp: otp.trim(), newPassword },
      })
      setMode('login')
      setOtp('')
      setNewPassword('')
      setConfirmPassword('')
      setResetMsg('Password updated. You can now log in with your new password.')
    } catch (err) {
      setResetError(err?.payload?.error || err?.message || 'Could not reset password.')
    } finally {
      setResetBusy(false)
    }
  }
  const handleRequestLoginCode = async (e) => {
  e.preventDefault()
  setResetError('')
  setResetMsg('')
  const trimmed = resetEmail.trim().toLowerCase()
  if (!/^\S+@\S+\.\S+$/.test(trimmed)) {
    setResetError('Enter a valid email address.')
    return
  }
  setResetBusy(true)
  try {
    const res = await api('/auth/login-otp/request', { method: 'POST', body: { email: trimmed } })
    setResetEmail(trimmed)
    setOtp('')
    setResetMsg(res?.message || 'If an account exists for that email, a login code has been sent.')
    setMode('otp-verify')
  } catch (err) {
    setResetError(err?.payload?.error || err?.message || 'Could not send the code.')
  } finally {
    setResetBusy(false)
  }
}

const handleLoginWithCode = async (e) => {
  e.preventDefault()
  setResetError('')
  if (!/^\d{6}$/.test(otp.trim())) {
    setResetError('Enter the 6-digit code.')
    return
  }
  setResetBusy(true)
  try {
    const { user } = await api('/auth/login-otp/verify', {
      method: 'POST',
      body: { email: resetEmail, otp: otp.trim() },
    })
    signIn(user)
    redirectAfterAuth(navigate, state, user)
  } catch (err) {
    setResetError(err?.payload?.error || err?.message || 'Could not verify code.')
  } finally {
    setResetBusy(false)
  }
}

if (mode === 'otp-request') {
  return (
    <AuthLayout
      title="Log in with email code"
      subtitle="We will email you a 6-digit code. No password needed."
      footer={
        <button
          type="button"
          onClick={() => { setMode('login'); setResetError(''); setResetMsg('') }}
          className="font-semibold text-main hover:underline"
        >
          Log in with password instead
        </button>
      }
    >
      <form onSubmit={handleRequestLoginCode} noValidate className="grid gap-5">
        <div>
          <label htmlFor="otp-login-email" className="mb-1.5 block text-sm font-medium">Email</label>
          <input
            id="otp-login-email"
            type="email"
            autoComplete="email"
            value={resetEmail}
            onChange={(e) => setResetEmail(e.target.value)}
            className="w-full rounded border border-main/30 bg-paper px-3.5 py-2.5 text-base"
          />
        </div>
        {resetError && <p role="alert" className="font-medium text-danger">{resetError}</p>}
        <button type="submit" className="btn btn-primary" disabled={resetBusy}>
          {resetBusy ? 'Sending code…' : 'Send login code'}
        </button>
      </form>
    </AuthLayout>
  )
}

if (mode === 'otp-verify') {
  return (
    <AuthLayout
      title="Enter your code"
      subtitle={`Enter the 6-digit code sent to ${resetEmail}.`}
      footer={
        <button
          type="button"
          onClick={() => { setMode('login'); setResetError(''); setResetMsg('') }}
          className="font-semibold text-main hover:underline"
        >
          Log in with password instead
        </button>
      }
    >
      <form onSubmit={handleLoginWithCode} noValidate className="grid gap-5">
        <input
          aria-label="Login code"
          inputMode="numeric"
          autoComplete="one-time-code"
          placeholder="123456"
          value={otp}
          onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
          className="w-full rounded border border-main/30 bg-paper px-3.5 py-2.5 text-base text-slate-900 placeholder:text-slate-400 tracking-[0.25em]"
        />
        {resetMsg && <p role="status" className="text-sm text-soft">{resetMsg}</p>}
        {resetError && <p role="alert" className="font-medium text-danger">{resetError}</p>}
        <button type="submit" className="btn btn-primary" disabled={resetBusy}>
          {resetBusy ? 'Verifying…' : 'Log in'}
        </button>
        <button
          type="button"
          onClick={() => handleRequestLoginCode({ preventDefault() {} })}
          disabled={resetBusy}
          className="text-sm text-soft hover:underline"
        >
          Resend code
        </button>
      </form>
    </AuthLayout>
  )
}

  if (mode === 'verify') {
    return (
      <AuthLayout title="Verify your email" subtitle={`Enter the code sent to ${resetEmail}.`}>
        <form onSubmit={handleVerify} noValidate className="grid gap-5">
          <input
            aria-label="Verification code"
            inputMode="numeric"
            autoComplete="one-time-code"
            placeholder="123456"
            value={otp}
            onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
            className="w-full rounded border border-main/30 bg-paper px-3.5 py-2.5 text-base text-slate-900 placeholder:text-slate-400 tracking-[0.25em]"
          />
          {resetMsg && <p role="status" className="text-sm text-soft">{resetMsg}</p>}
          {resetError && <p role="alert" className="font-medium text-danger">{resetError}</p>}
          <button type="submit" className="btn btn-primary" disabled={resetBusy}>
            {resetBusy ? 'Verifying…' : 'Verify & continue'}
          </button>
          <button type="button" onClick={() => sendCode(resetEmail)} className="text-sm text-soft hover:underline">
            Resend code
          </button>
        </form>
      </AuthLayout>
    )
  }

  if (mode === 'forgot-request') {
    return (
      <AuthLayout
        title="Forgot password"
        subtitle="Enter your email address to receive a 6-digit reset code."
        footer={
          <button
            type="button"
            onClick={() => {
              setMode('login')
              setResetError('')
              setResetMsg('')
            }}
            className="font-semibold text-main hover:underline"
          >
            Back to log in
          </button>
        }
      >
        <form onSubmit={handleRequestReset} noValidate className="grid gap-5">
          <div>
            <label htmlFor="reset-email" className="mb-1.5 block text-sm font-medium">
              Email
            </label>
            <input
              id="reset-email"
              type="email"
              autoComplete="email"
              value={resetEmail}
              onChange={(e) => setResetEmail(e.target.value)}
              className="w-full rounded border border-main/30 bg-paper px-3.5 py-2.5 text-base"
            />
          </div>
          {resetError && <p role="alert" className="font-medium text-danger">{resetError}</p>}
          <button type="submit" className="btn btn-primary" disabled={resetBusy}>
            {resetBusy ? 'Sending code…' : 'Send reset code'}
          </button>
        </form>
      </AuthLayout>
    )
  }

  if (mode === 'forgot-reset') {
    return (
      <AuthLayout
        title="Reset password"
        subtitle={`Enter the code sent to ${resetEmail} and choose a new password.`}
        footer={
          <button
            type="button"
            onClick={() => {
              setMode('login')
              setResetError('')
            }}
            className="font-semibold text-main hover:underline"
          >
            Back to log in
          </button>
        }
      >
        <form onSubmit={handleResetPassword} noValidate className="grid gap-5">
          <div>
            <label htmlFor="reset-otp" className="mb-1.5 block text-sm font-medium">
              6-digit reset code
            </label>
            <input
              id="reset-otp"
              type="text"
              inputMode="numeric"
              maxLength={6}
              value={otp}
              onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
              placeholder="123456"
              className="w-full rounded border border-main/30 bg-paper px-3.5 py-2.5 text-base text-slate-900 placeholder:text-slate-400 tracking-[0.25em]"
            />
          </div>
          <div>
            <label htmlFor="new-password" className="mb-1.5 block text-sm font-medium">
              New password
            </label>
            <input
              id="new-password"
              type="password"
              autoComplete="new-password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="w-full rounded border border-main/30 bg-paper px-3.5 py-2.5 text-base"
            />
          </div>
          <div>
            <label htmlFor="confirm-new-password" className="mb-1.5 block text-sm font-medium">
              Confirm new password
            </label>
            <input
              id="confirm-new-password"
              type="password"
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="w-full rounded border border-main/30 bg-paper px-3.5 py-2.5 text-base"
            />
          </div>
          {resetMsg && <p role="status" className="text-sm text-soft">{resetMsg}</p>}
          {resetError && <p role="alert" className="font-medium text-danger">{resetError}</p>}
          <button type="submit" className="btn btn-primary" disabled={resetBusy}>
            {resetBusy ? 'Updating password…' : 'Update password'}
          </button>
        </form>
      </AuthLayout>
    )
  }

  return (
    <AuthLayout
      title="Welcome back"
      subtitle="Log in to your AAKDE account."
      footer={<>New to AAKDE? <Link to="/register" state={state} className="font-semibold text-main hover:underline">Create an account</Link></>}
    >
      {state?.reason === 'demo-limit' && (
        <p className="mb-5 text-sm text-soft">You have used your free demo for this exam. Log in or create an account to keep practising.</p>
      )}
      {resetMsg && <p role="status" className="mb-4 text-sm text-success">{resetMsg}</p>}
      <form onSubmit={submit} noValidate className="grid gap-5">
        <div className="mt-5 text-center">
  <button
    type="button"
    onClick={() => {
      setResetEmail(props('email').value || '')
      setResetError('')
      setResetMsg('')
      setMode('otp-request')
    }}
    className="text-sm font-semibold text-main hover:underline"
  >
    Log in with email code instead
  </button>
</div>
        <Field label="Email" type="email" autoComplete="email" {...props('email')} />
        <Field label="Password" type="password" autoComplete="current-password" {...props('password')} />
        <div className="-mt-2 flex justify-end">
          <button
            type="button"
            onClick={() => {
              setResetEmail(props('email').value || '')
              setResetError('')
              setResetMsg('')
              setMode('forgot-request')
            }}
            className="text-xs font-medium text-soft hover:text-main hover:underline"
          >
            Forgot password?
          </button>
        </div>
        {formError && <p role="alert" className="font-medium text-danger">{formError}</p>}
        <button type="submit" className="btn btn-primary" disabled={loading}>
          {loading ? 'Logging in…' : 'Log in'}
        </button>
      </form>
    </AuthLayout>
  )
}