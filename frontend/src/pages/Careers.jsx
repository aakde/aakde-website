import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import Navbar from '../components/Navbar'
import useAuth from '../hooks/useAuth'
import { api, BASE } from '../lib/api'

const input = 'w-full rounded border border-slate-300 bg-white px-3.5 py-2.5 text-slate-900'

function ApplyForm({ job, user, onSent }) {
  const [status, setStatus] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async (e) => {
    e.preventDefault()
    const body = new FormData(e.currentTarget)
    if (body.get('resume').size > 2 * 1024 * 1024) return setStatus('Resume must be under 2 MB.')
    setBusy(true)
    setStatus('')
    try {
      const res = await fetch(`${BASE}/api/careers/${job.id}/apply`, { method: 'POST', credentials: 'include', body })
      const data = await res.json().catch(() => ({}))
      if (res.ok || res.status === 409) return onSent()
      setStatus(data.error || 'Could not send your application.')
    } catch {
      setStatus('Cannot reach the server. Please try again.')
    }
    setBusy(false)
  }

  return (
    <form onSubmit={submit} className="mt-5 grid max-w-xl gap-4">
      <p className="text-sm">Applying as {user?.email}</p>
      <input name="name" required minLength={2} defaultValue={user?.name ?? ''} placeholder="Full name" aria-label="Full name" className={input} />
      <input name="phone" type="tel" defaultValue={user?.phone ?? ''} placeholder="Mobile (optional)" aria-label="Mobile" className={input} />
      <textarea name="message" rows={4} maxLength={2000} placeholder="Why are you interested? (optional)" aria-label="Message" className={input} />
      <label className="text-sm font-medium">Resume (PDF, max 2 MB)
        <input name="resume" type="file" accept="application/pdf" required className="mt-1 block" />
      </label>
      {status && <p role="alert" className="font-medium text-danger">{status}</p>}
      <button type="submit" disabled={busy} className="btn btn-primary justify-self-start">
        {busy ? 'Sending…' : 'Submit application'}
      </button>
    </form>
  )
}

export default function Careers() {
  const { user, isLoggedIn, ready } = useAuth()
  const [params, setParams] = useSearchParams()
  const [jobs, setJobs] = useState(null)
  const [applied, setApplied] = useState([])
  const [error, setError] = useState('')

  useEffect(() => {
    api('/careers').then(setJobs).catch((e) => setError(e.message))
  }, [])

  useEffect(() => {
    if (isLoggedIn) api('/careers/applied').then(setApplied).catch(() => {})
    else setApplied([])
  }, [isLoggedIn])

  const action = (job) => {
    if (!ready) return null
    if (!isLoggedIn) {
      return <Link to="/login" state={{ from: `/careers?apply=${job.id}` }} className="btn btn-primary mt-5 inline-block">Log in to apply</Link>
    }
    if (applied.includes(job.id)) {
      return <p role="status" className="mt-5 font-medium">✓ You have applied for this position.</p>
    }
    if (params.get('apply') === job.id) {
      return <ApplyForm job={job} user={user} onSent={() => setApplied((a) => [...a, job.id])} />
    }
    return <button type="button" onClick={() => setParams({ apply: job.id })} className="btn btn-primary mt-5">Apply</button>
  }

  return (
    <>
      <Navbar />
      <header data-theme="dark" className="bg-navy py-16 text-main">
        <div className="wrap">
          <h1 className="font-display text-4xl font-bold text-accent md:text-5xl">Careers</h1>
          <p className="mt-3 text-soft">Open positions at AAKDE.</p>
        </div>
      </header>
      <main data-theme="light" className="bg-paper py-16 text-main">
        <div className="wrap grid gap-5">
          {error && <p role="alert">{error}</p>}
          {!jobs && !error && <p>Loading…</p>}
          {jobs?.length === 0 && <p>No open positions right now.</p>}
          {jobs?.map((job) => (
            <article key={job.id} className="rounded-xl border border-slate-200 bg-white p-7">
              <h2 className="text-2xl font-semibold">{job.title}</h2>
              <p className="mt-1 text-sm text-soft">{[job.type, job.location].filter(Boolean).join(' · ')}</p>
              <p className="mt-4 whitespace-pre-line">{job.description}</p>
              {job.requirements && <p className="mt-3 whitespace-pre-line">{job.requirements}</p>}
              {action(job)}
            </article>
          ))}
        </div>
      </main>
    </>
  )
}