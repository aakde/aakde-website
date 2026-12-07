import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, Navigate, useLocation } from 'react-router-dom'
import { api } from '../../lib/api'
import useAuth from '../../hooks/useAuth'
import { DASH } from '../../components/ui'
import logo from '../../assets/aakde_logo.png'

const STATUSES = ['NEW', 'READ', 'REPLIED']
const STATUS_LABEL = { NEW: 'New', READ: 'Read', REPLIED: 'Replied' }
const TOPIC_LABEL = {
  GENERAL: 'General',
  OJT: 'OJT',
  CORPORATE: 'Corporate training',
  PROGRAM: 'Program',
  CONSULTING: 'Consulting',
  SUPPORT: 'Project support',
}
const STATUS_CHIP = {
  NEW: 'bg-accent text-accent-ink',
  READ: 'border border-main/30 text-soft',
  REPLIED: 'border border-success text-success',
}

// The server may send a Date string or UTC text such as "2026-11-26 09:10:48.497"
function toDate(value) {
  if (!value) return null
  const text = String(value).trim().replace(' ', 'T')
  const hasZone = /(Z|[+-]\d{2}(:?\d{2})?)$/i.test(text.slice(10))
  const date = new Date(hasZone ? text : `${text}Z`)
  return Number.isNaN(date.getTime()) ? null : date
}
const formatDate = (value) => toDate(value)?.toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) ?? ''

const ghostBtn = 'btn border border-main/30 px-4 py-2 text-sm text-main hover:bg-main/10'

export default function AdminEnquiries() {
  const { user, isLoggedIn, ready, logout } = useAuth()
  const location = useLocation()
  const allowed = user?.role === 'ADMIN' || user?.role === 'STAFF'

  const [rows, setRows] = useState(null) // null while the first load is running
  const [filter, setFilter] = useState('ALL')
  const [error, setError] = useState('')

  // A 401 means the session has expired: sign out here too, and the page sends you to the login screen.
  // Any other problem is shown as a message.
  const handleError = useCallback(
    (err) => {
      if (err.status === 401) Promise.resolve(logout()).catch(() => {})
      else setError(err.message)
    },
    [logout]
  )

  const load = useCallback(async () => {
    setError('')
    try {
      setRows(await api('/admin/enquiries'))
    } catch (err) {
      handleError(err)
      setRows((current) => current ?? [])
    }
  }, [handleError])

  useEffect(() => {
    if (ready && allowed) load()
  }, [ready, allowed, load])

  const counts = useMemo(() => {
    const c = { ALL: rows?.length ?? 0, NEW: 0, READ: 0, REPLIED: 0 }
    for (const r of rows ?? []) c[r.status] = (c[r.status] ?? 0) + 1
    return c
  }, [rows])

  const visible = useMemo(() => (rows ?? []).filter((r) => filter === 'ALL' || r.status === filter), [rows, filter])

  // Shows the change at once. If the server says no, only THIS enquiry goes back to how it was,
  // so another change made in the meantime is not undone.
  const setStatus = async (id, status) => {
    const old = rows.find((r) => r.id === id).status
    const set = (s) => setRows((list) => list.map((r) => (r.id === id ? { ...r, status: s } : r)))
    set(status)
    setError('')
    try {
      await api(`/admin/enquiries/${id}`, { method: 'PATCH', body: { status } })
    } catch (err) {
      set(old)
      handleError(err)
    }
  }

  if (!ready) return null
  if (!isLoggedIn) return <Navigate to="/login" replace state={{ from: location.pathname }} />
  if (!allowed) {
    return (
      <main data-theme="light" className="grid min-h-svh place-items-center bg-paper p-6 text-center text-main">
        <div>
          <h1 className="text-3xl font-semibold">No access</h1>
          <p className="mt-3 text-soft">This page is for AAKDE staff. Your account is not a staff account.</p>
          <Link to="/admin/questions" className="text-main/70 transition hover:text-main">Questions</Link>
          <Link to="/" className="btn btn-primary mt-8">Back to the website</Link>
        </div>
      </main>
    )
  }

  return (
    <div data-theme="light" className="min-h-svh bg-paper text-main">
      <header data-theme="dark" className="bg-navy text-main">
        <div className="wrap flex h-18 items-center justify-between gap-4">
          <img src={logo} alt="AAKDE" className="h-10 w-auto" />
          <p className="font-display text-sm font-semibold">Admin</p>
          <div className="flex items-center gap-5 text-sm">
            <Link to="/" className="text-main/70 transition hover:text-main">Website</Link>
            <button type="button" onClick={logout} className="text-main/70 transition hover:text-main">Log out</button>
          </div>
        </div>
      </header>

      <main className="wrap py-10 md:py-14">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-3xl font-semibold tracking-tight md:text-4xl">Enquiries</h1>
            <p className="mt-2 text-soft">Messages from the website, newest first. Signed in as {user?.name}.</p>
          </div>
          <button type="button" onClick={load} className={ghostBtn}>Refresh</button>
        </div>

        <div role="group" aria-label="Filter by status" className="mt-8 flex flex-wrap gap-2">
          {['ALL', ...STATUSES].map((s) => (
            <button
              key={s}
              type="button"
              aria-pressed={filter === s}
              onClick={() => setFilter(s)}
              className={`border ${DASH} px-4 py-2 text-sm font-medium transition ${filter === s ? 'bg-accent text-accent-ink' : 'hover:bg-main/5'}`}
            >
              {s === 'ALL' ? 'All' : STATUS_LABEL[s]} ({counts[s]})
            </button>
          ))}
        </div>

        {error && <p role="alert" className="mt-6 font-medium text-danger">{error}</p>}

        <div className="mt-8 grid gap-4">
          {rows === null && <p role="status" className="text-soft">Loading… the server can take a moment to wake up.</p>}
          {rows !== null && visible.length === 0 && (
            <p className="text-soft">{filter === 'ALL' ? 'No enquiries yet.' : `No ${STATUS_LABEL[filter].toLowerCase()} enquiries.`}</p>
          )}

          {visible.map((r) => (
            <article key={r.id} className={`border ${DASH} p-6 ${r.status === 'NEW' ? 'bg-primary/5' : ''}`}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="font-display text-lg font-semibold">{r.name}</h2>
                  <p className="mt-1 text-sm text-soft">
                    <a href={`mailto:${r.email}`} className="underline">{r.email}</a>
                    {r.phone && (
                      <>
                        {' · '}
                        <a href={`tel:${r.phone.replace(/\s+/g, '')}`} className="underline">{r.phone}</a>
                      </>
                    )}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-xs font-semibold uppercase tracking-[0.1em]">
                  <span className={`border ${DASH} px-2 py-1`}>{TOPIC_LABEL[r.topic] ?? r.topic}</span>
                  <span className={`px-2 py-1 ${STATUS_CHIP[r.status]}`}>{STATUS_LABEL[r.status] ?? r.status}</span>
                </div>
              </div>

              <p className="mt-4 font-medium">{r.subject || 'No subject'}</p>
              {r.program && <p className="mt-1 text-sm text-soft">Program: {r.program}</p>}
              <p className="mt-3 whitespace-pre-wrap text-soft">{r.message}</p>
              <p className="mt-3 text-xs text-soft">{formatDate(r.createdAt)}</p>

              <div className="mt-5 flex flex-wrap gap-3">
                <a
                  href={`mailto:${r.email}?subject=${encodeURIComponent(`Re: ${r.subject || 'Your enquiry to AAKDE'}`)}`}
                  className="btn btn-primary px-4 py-2 text-sm"
                >
                  Reply by email
                </a>
                {STATUSES.filter((s) => s !== r.status).map((s) => (
                  <button key={s} type="button" onClick={() => setStatus(r.id, s)} className={ghostBtn}>
                    Mark {STATUS_LABEL[s].toLowerCase()}
                  </button>
                ))}
              </div>
            </article>
          ))}
        </div>
      </main>
    </div>
  )
}