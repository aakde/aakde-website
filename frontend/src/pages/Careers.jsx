import { useEffect, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import Navbar from '../components/Navbar'
import useAuth from '../hooks/useAuth'
import { api, BASE } from '../lib/api'

const input = 'w-full rounded border border-slate-300 bg-white px-3.5 py-2.5 text-slate-900'
const card = 'rounded-xl border border-slate-200 bg-white p-6 md:p-8'
const meta = (job) => [job.type, job.location].filter(Boolean).join(' · ')

// Turns the plain text typed in admin into headings, paragraphs and bullet lists
function RichText({ text }) {
  const blocks = []
  for (const line of String(text ?? '').split('\n').map((l) => l.trim()).filter(Boolean)) {
    if (/^[•\-*]\s*/.test(line)) {
      const item = line.replace(/^[•\-*]\s*/, '')
      const last = blocks[blocks.length - 1]
      if (last?.items) last.items.push(item)
      else blocks.push({ items: [item] })
    } else {
      blocks.push({ line, heading: line.length < 40 && !/[.:]/.test(line) })
    }
  }
  return blocks.map((b, i) => {
    if (b.items) return <ul key={i} className="mt-2 list-disc space-y-1 pl-5">{b.items.map((t, j) => <li key={j}>{t}</li>)}</ul>
    if (b.heading) return <h3 key={i} className="mt-6 text-lg font-semibold">{b.line}</h3>
    return <p key={i} className="mt-3">{b.line}</p>
  })
}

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
    <form onSubmit={submit} className="grid gap-4">
      <p className="break-all text-sm text-soft">Applying as {user?.email}</p>
      <input name="name" required minLength={2} defaultValue={user?.name ?? ''} placeholder="Full name" aria-label="Full name" className={input} />
      <input name="phone" type="tel" defaultValue={user?.phone ?? ''} placeholder="Mobile (optional)" aria-label="Mobile" className={input} />
      <textarea name="message" rows={4} maxLength={2000} placeholder="Why are you interested? (optional)" aria-label="Message" className={input} />
      <label className="text-sm font-medium">Resume (PDF, max 2 MB)
        <input name="resume" type="file" accept="application/pdf" required className="mt-1 block w-full" />
      </label>
      {status && <p role="alert" className="font-medium text-danger">{status}</p>}
      <button type="submit" disabled={busy} className="btn btn-primary">{busy ? 'Sending…' : 'Submit application'}</button>
    </form>
  )
}

export default function Careers() {
  const { id } = useParams()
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

  const job = jobs?.find((j) => j.id === id)

  const action = () => {
    if (!ready) return null
    if (!isLoggedIn) {
      return <Link to="/login" state={{ from: `/careers/${job.id}?apply=1` }} className="btn btn-primary block text-center">Log in to apply</Link>
    }
    if (applied.includes(job.id)) return <p role="status" className="font-medium">✓ You have applied for this position.</p>
    if (params.get('apply')) return <ApplyForm job={job} user={user} onSent={() => setApplied((a) => [...a, job.id])} />
    return <button type="button" onClick={() => setParams({ apply: '1' })} className="btn btn-primary w-full">Apply now</button>
  }

  return (
    <>
      <Navbar />
      <header data-theme="dark" className="bg-navy py-12 text-main">
        <div className="wrap">
          {id && <Link to="/careers" className="text-sm text-soft hover:underline">← All positions</Link>}
          <h1 className="mt-2 font-display text-3xl font-bold text-accent md:text-4xl">{id ? job?.title ?? 'Position' : 'Careers'}</h1>
          <p className="mt-2 text-soft">{id ? job && meta(job) : 'Open positions at AAKDE.'}</p>
        </div>
      </header>

      <main data-theme="light" className="min-h-[50svh] bg-paper py-12 text-main">
        <div className="wrap">
          {error && <p role="alert">{error}</p>}
          {!jobs && !error && <p>Loading…</p>}

          {!id && jobs && (
            <>
              <p className="mb-4 text-sm text-soft">{jobs.length} open position{jobs.length === 1 ? '' : 's'}</p>
              <ul className="grid gap-4">
                {jobs.map((j) => (
                  <li key={j.id}>
                    <Link to={`/careers/${j.id}`} className={`${card} flex flex-wrap items-center justify-between gap-4 transition hover:border-accent`}>
                      <div className="min-w-0 flex-1 basis-72">
                        <h2 className="text-xl font-semibold">{j.title}</h2>
                        <p className="mt-1 text-sm text-soft">{meta(j)}</p>
                        <p className="mt-2 line-clamp-2">{j.description}</p>
                      </div>
                      <span className="font-semibold text-accent">{applied.includes(j.id) ? '✓ Applied' : 'View details →'}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </>
          )}

          {id && jobs && !job && <p>This position is no longer open.</p>}
          {job && (
            <div className="grid items-start gap-6 lg:grid-cols-[1fr_22rem]">
              <article className={card}>
                <RichText text={job.description} />
                {job.requirements && (
                  <>
                    <h2 className="mt-8 border-t border-slate-200 pt-6 text-xl font-semibold">Requirements</h2>
                    <RichText text={job.requirements} />
                  </>
                )}
              </article>
              <aside className={`${card} lg:sticky lg:top-24`}>
                <h2 className="mb-4 text-lg font-semibold">Apply for this role</h2>
                {action()}
              </aside>
            </div>
          )}
        </div>
      </main>
    </>
  )
}