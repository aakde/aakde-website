import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, Navigate, useLocation } from 'react-router-dom'
import { ChevronDown, Menu, X } from 'lucide-react'
import useAuth from '../hooks/useAuth'
import { getMyAttempts } from '../features/sarav/testsApi' // adjust import path if needed
import { api } from '../lib/api'
import { DASH } from '../components/ui'
import StudentGrowthView from '../components/StudentGrowthView'
import AccountMenu from '../components/AccountMenu'
import { navLinks, services } from '../data'
import { lastAdminPath } from '../lib/access'
import logo from '../assets/aakde_logo.png'

function fmtScore(n) {
  const num = Number(n ?? 0)
  return Number.isInteger(num) ? String(num) : num.toFixed(2).replace(/\.?0+$/, '')
}

function fmtDate(value) {
  if (!value) return '-'
  const text = String(value).replace(' ', 'T')
  const hasZone = /(Z|[+-]\d{2}(:?\d{2})?)$/i.test(text.slice(10))
  const d = new Date(hasZone ? text : `${text}Z`)
  if (Number.isNaN(d.getTime())) return String(value)
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

const fetchGrowth = (url) => api(url.startsWith('/api') ? url.slice(4) : url)

const navLink = 'text-main/80 transition hover:text-main'

function ProfileServicesMenu({ pathname, onNavigate }) {
  const [open, setOpen] = useState(false)
  const box = useRef(null)

  useEffect(() => { setOpen(false) }, [pathname])

  useEffect(() => {
    if (!open) return
    const onDown = (e) => { if (!box.current?.contains(e.target)) setOpen(false) }
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  return (
    <div ref={box} className="relative">
      <button
        type="button"
        aria-expanded={open}
        aria-haspopup="true"
        onClick={() => setOpen((o) => !o)}
        className={`flex items-center gap-1 ${navLink}`}
      >
        Services
        <ChevronDown size={14} aria-hidden="true" className={`transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <ul className="mt-2 space-y-1 pl-3 md:absolute md:left-1/2 md:top-full md:z-20 md:mt-3 md:w-72 md:-translate-x-1/2 md:rounded-xl md:border md:border-line md:bg-navy md:p-2 md:pl-2 md:shadow-2xl">
          {services.map(({ slug, name, word }) => (
            <li key={slug}>
              <Link
                to={`/services/${slug}`}
                onClick={() => { setOpen(false); onNavigate?.() }}
                className="flex items-center justify-between gap-3 rounded-lg px-3 py-2 text-sm text-main/85 transition hover:bg-white/10 hover:text-main"
              >
                <span>{name}</span>
                {word && <span aria-hidden="true" className="font-dev text-highlight">{word}</span>}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

export default function Profile() {
  const { user, isLoggedIn, ready } = useAuth()
  const location = useLocation()
  const [menuOpen, setMenuOpen] = useState(false)
  const [attempts, setAttempts] = useState([])
  const [loadingAttempts, setLoadingAttempts] = useState(true)
  const [loadError, setLoadError] = useState('')
  const isStaff = ['ADMIN', 'STAFF'].includes(user?.role)

  useEffect(() => {
    if (!ready || !isLoggedIn) return
    let live = true
    setLoadingAttempts(true)
    setLoadError('')
    getMyAttempts()
      .then((rows) => {
        if (live) setAttempts(Array.isArray(rows) ? rows : [])
      })
      .catch(() => {
        if (live) setLoadError('Could not load your attempts. Please refresh the page.')
      })
      .finally(() => {
        if (live) setLoadingAttempts(false)
      })
    return () => {
      live = false
    }
  }, [ready, isLoggedIn])

  const summary = useMemo(() => {
    const submitted = attempts.filter((a) => a.status === 'SUBMITTED')
    const totalScore = submitted.reduce((acc, a) => acc + Number(a.score ?? 0), 0)
    const totalMax = submitted.reduce((acc, a) => acc + Number(a.maxScore ?? 0), 0)
    const avgPct = totalMax > 0 ? Math.round((totalScore / totalMax) * 100) : 0
    return {
      totalAttempts: attempts.length,
      submittedCount: submitted.length,
      avgPct,
    }
  }, [attempts])

  const liveExams = useMemo(() => {
    const names = new Set()
    for (const a of attempts) {
      const label = a.examName || (a.examSlug ? a.examSlug.toUpperCase() : null)
      if (label) names.add(label)
    }
    return [...names]
  }, [attempts])

  if (!ready) return null
  if (!isLoggedIn) return <Navigate to="/login" replace state={{ from: location.pathname }} />

  return (
    <div data-theme="light" className="min-h-svh bg-white text-main">
      <header data-theme="dark" className="sticky top-0 z-10 border-b border-line bg-navy text-main">
        <div className="wrap relative flex h-18 items-center justify-between gap-6">
          <Link to="/" className="shrink-0">
            <img src={logo} alt="AAKDE" className="h-10 w-auto" />
          </Link>

          <div className="flex items-center gap-4 md:gap-7">
            <nav
              aria-label="Profile navigation"
              className={`${
                menuOpen ? 'flex' : 'hidden'
              } absolute left-0 right-0 top-18 flex-col gap-3 border-b border-line bg-navy px-6 py-4 text-sm md:static md:flex md:flex-row md:items-center md:gap-7 md:border-0 md:bg-transparent md:bg-none md:p-0`}
            >
              {navLinks.map((l) => {
                if (l.id === 'services') {
                  return (
                    <ProfileServicesMenu
                      key={l.id}
                      pathname={location.pathname}
                      onNavigate={() => setMenuOpen(false)}
                    />
                  )
                }

                const Item = l.id === 'contact' ? Link : 'a'
                const target = l.id === 'contact' ? { to: '/contact' } : { href: `/#${l.id}` }

                return (
                  <Item key={l.id} {...target} onClick={() => setMenuOpen(false)} className={navLink}>
                    {l.label}
                  </Item>
                )
              })}

              {isStaff && (
                <Link
                  to={lastAdminPath()}
                  onClick={() => setMenuOpen(false)}
                  className="font-medium text-accent transition hover:underline"
                >
                  Admin
                </Link>
              )}
            </nav>

            <AccountMenu />

            <button
              type="button"
              aria-label="Toggle navigation"
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen((o) => !o)}
              className="text-main md:hidden"
            >
              {menuOpen ? <X size={22} /> : <Menu size={22} />}
            </button>
          </div>
        </div>
      </header>

      <main className="wrap py-10 md:py-14">
        <div className="space-y-10">
          <div className={`flex flex-wrap items-end justify-between gap-4 border-b ${DASH} pb-6`}>
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-soft">Student Dashboard</p>
              <h1 className="mt-2 text-3xl font-semibold tracking-tight md:text-4xl">My profile</h1>
            </div>
            <div className="flex flex-wrap gap-3">
              <Link to="/sarav/test/iss-full-1" className="btn btn-primary px-5 py-2.5 text-sm">
                Start ISS Full Test
              </Link>
              <Link to="/services/sarav" className="btn btn-ghost px-5 py-2.5 text-sm">
                Browse Exams
              </Link>
              <Link to="/contact" className="btn btn-ghost px-5 py-2.5 text-sm">
                Contact Support
              </Link>
            </div>
          </div>

          <section className="grid gap-6 lg:grid-cols-12">
            <div className={`border ${DASH} bg-white p-6 lg:col-span-5`}>
              <h2 className="mb-4 text-lg font-semibold">Account details</h2>
              <dl className="space-y-4">
                <div>
                  <dt className="text-xs uppercase tracking-[0.12em] text-soft">Name</dt>
                  <dd className="mt-1 text-base font-semibold text-main">{user?.name || 'Not added yet'}</dd>
                </div>
                <div>
                  <dt className="text-xs uppercase tracking-[0.12em] text-soft">Email</dt>
                  <dd className="mt-1 text-base font-semibold text-main">{user?.email ?? '-'}</dd>
                </div>
                <div>
                  <dt className="text-xs uppercase tracking-[0.12em] text-soft">Account type</dt>
                  <dd className="mt-1 text-base font-semibold capitalize text-main">
                    {user?.role?.toLowerCase() ?? '-'}
                  </dd>
                </div>
              </dl>
            </div>

            <div className={`flex flex-col justify-between border ${DASH} bg-white p-6 lg:col-span-7`}>
              <div>
                <h2 className="mb-4 text-lg font-semibold">Performance overview</h2>
                <dl className={`grid grid-cols-3 border-y ${DASH}`}>
                  <div className="py-4 pr-3">
                    <dt className="text-xs uppercase tracking-[0.12em] text-soft">Total attempts</dt>
                    <dd className="mt-1 font-display text-3xl font-bold text-main">
                      {summary.totalAttempts}
                    </dd>
                  </div>
                  <div className="border-x border-line px-4 py-4">
                    <dt className="text-xs uppercase tracking-[0.12em] text-soft">Submitted</dt>
                    <dd className="mt-1 font-display text-3xl font-bold text-main">
                      {summary.submittedCount}
                    </dd>
                  </div>
                  <div className="py-4 pl-4">
                    <dt className="text-xs uppercase tracking-[0.12em] text-soft">Overall score %</dt>
                    <dd className="mt-1 font-display text-3xl font-bold text-accent">
                      {summary.avgPct}%
                    </dd>
                  </div>
                </dl>
              </div>

              <p className="mt-5 text-sm text-soft">
                {liveExams.length > 0 ? (
                  <>
                    Active attempt history covers{' '}
                    <strong className="text-main">{liveExams.join(', ')}</strong>.
                  </>
                ) : (
                  <>
                    Full blueprint tests are currently live for{' '}
                    <strong className="text-main">ISS</strong>. Additional examinations are coming soon.
                  </>
                )}
              </p>
            </div>
          </section>

          <StudentGrowthView mode="student" fetchGrowth={fetchGrowth} />

          <section className={`border ${DASH} bg-white p-6`}>
            <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-xl font-semibold">Attempted tests</h2>
              <span className="text-xs uppercase tracking-[0.15em] text-soft">
                {attempts.length} {attempts.length === 1 ? 'record' : 'records'}
              </span>
            </div>

            {loadingAttempts ? (
              <p className="text-sm text-soft">Loading attempt records…</p>
            ) : loadError ? (
              <p role="alert" className="text-sm font-medium text-danger">{loadError}</p>
            ) : attempts.length === 0 ? (
              <div className={`border ${DASH} bg-base/50 p-8 text-center`}>
                <p className="text-sm text-soft">You have not attempted any tests yet.</p>
                <Link to="/sarav/test/iss-full-1" className="btn btn-primary mt-4 px-5 py-2.5 text-sm">
                  Take ISS Full Test
                </Link>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[44rem] text-left text-sm">
                  <thead>
                    <tr className={`border-y ${DASH} text-xs uppercase tracking-[0.12em] text-soft`}>
                      <th scope="col" className="py-3 pr-4">Test</th>
                      <th scope="col" className="py-3 pr-4">Exam</th>
                      <th scope="col" className="py-3 pr-4">Status</th>
                      <th scope="col" className="py-3 pr-4">Score</th>
                      <th scope="col" className="py-3 pr-4">Correct / Wrong / Skipped</th>
                      <th scope="col" className="py-3">Date</th>
                    </tr>
                  </thead>
                  <tbody>
                    {attempts.map((att) => (
                      <tr key={att.id} className={`border-b ${DASH}`}>
                        <td className="py-3.5 pr-4 font-medium text-main">
                          {att.testSlug ? (
                            <Link to={`/sarav/test/${att.testSlug}`} className="hover:underline">
                              {att.testTitle}
                            </Link>
                          ) : (
                            att.testTitle
                          )}
                        </td>
                        <td className="py-3.5 pr-4 text-soft">{att.examName}</td>
                        <td className="py-3.5 pr-4">
                          <span
                            className={`inline-block px-2.5 py-0.5 text-xs font-semibold ${
                              att.status === 'SUBMITTED'
                                ? 'bg-success/15 text-success'
                                : 'bg-warning/20 text-main'
                            }`}
                          >
                            {att.status}
                          </span>
                        </td>
                        <td className="py-3.5 pr-4 font-semibold text-main">
                          {fmtScore(att.score)} / {fmtScore(att.maxScore)}
                        </td>
                        <td className="py-3.5 pr-4 text-soft">
                          {att.correctCount} / {att.wrongCount} / {att.skippedCount}
                        </td>
                        <td className="py-3.5 text-soft">
                          {fmtDate(att.submittedAt ?? att.startedAt)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      </main>
    </div>
  )
}