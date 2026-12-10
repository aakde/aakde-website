import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronDown } from 'lucide-react'
import { tests as localTests } from '../data/tests'
import { exams } from '../data/exams'
import { ScrollTrigger } from '../../../lib/gsap'
import ExamDetails from './ExamDetails'
import { DASH } from '../../../components/ui'
import { canTakeDemo, isLoggedIn } from '../../../lib/access'

const API_BASE = (import.meta.env.VITE_API_URL ?? '').replace(/\/$/, '')

function isFullBlueprintTest(t) {
  return Boolean(t?.hasBlueprint || t?.access === 'PAID' || /-full-/.test(String(t?.id ?? '')))
}

export default function MockTests() {
  // All exams start closed, so the whole list is visible
  const [openId, setOpenId] = useState(null)
  const [testsByExam, setTestsByExam] = useState(() => {
    const grouped = {}
    for (const t of localTests) {
      grouped[t.exam] = grouped[t.exam] ?? []
      grouped[t.exam].push(t)
    }
    return grouped
  })

  useEffect(() => {
    let live = true
    Promise.all(
      exams.map(async (e) => {
        try {
          const res = await fetch(`${API_BASE}/api/exams/${encodeURIComponent(e.id)}/tests`, {
            credentials: 'include',
          })
          if (!res.ok) return [e.id, null]
          const list = await res.json()
          return [e.id, Array.isArray(list) && list.length ? list : null]
        } catch {
          return [e.id, null]
        }
      })
    ).then((entries) => {
      if (!live) return
      setTestsByExam((prev) => {
        const next = { ...prev }
        for (const [examId, remoteList] of entries) {
          if (remoteList) next[examId] = remoteList
        }
        return next
      })
    })
    return () => {
      live = false
    }
  }, [])

  // Opening or closing a row changes the page height, so re-measure the scroll animations
  useEffect(() => {
    ScrollTrigger.refresh()
  }, [openId])

  const loggedIn = isLoggedIn()

  return (
    <div>
      <div data-reveal className="mb-10 max-w-2xl">
        <h3 className="text-2xl font-semibold md:text-3xl">Examinations</h3>
        <p className="mt-3 text-soft">
          Choose an examination to read about it, start its demo test, or launch a full practice test.
        </p>
      </div>

      <ul className={`border-t ${DASH}`}>
        {exams.map((e) => {
          const examTests = testsByExam[e.id] ?? localTests.filter((t) => t.exam === e.id)
          const demo = examTests.find((t) => !isFullBlueprintTest(t)) ?? examTests[0]
          const fullTest = examTests.find((t) => isFullBlueprintTest(t))
          const isOpen = openId === e.id
          const demoLocked = demo && !canTakeDemo(e.id) // free demo already used: ask to sign in

          return (
            <li key={e.id} data-reveal className={`border-b ${DASH}`}>
              <div className="flex flex-wrap items-center gap-2 md:flex-nowrap md:gap-4">
                <h4 className="min-w-0 flex-1">
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    aria-controls={`exam-${e.id}`}
                    onClick={() => setOpenId(isOpen ? null : e.id)}
                    className="flex w-full items-center gap-4 py-5 text-left transition-colors hover:bg-main/3"
                  >
                    <span aria-hidden="true" className="h-2 w-2 shrink-0 bg-bright" />
                    <span className="flex-1 text-lg font-medium">{e.name}</span>
                    <ChevronDown
                      size={20}
                      aria-hidden="true"
                      className={`shrink-0 transition-transform ${isOpen ? 'rotate-180' : ''}`}
                    />
                  </button>
                </h4>

                {demo ? (
                  <Link
                    to={demoLocked ? '/login' : `/sarav/test/${demo.id}`}
                    state={demoLocked ? { from: `/sarav/test/${demo.id}`, reason: 'demo-limit' } : undefined}
                    aria-label={demoLocked ? `Sign in to keep practising ${e.name}` : `Start the demo test for ${e.name}`}
                    className="btn btn-primary shrink-0 px-4 py-2 text-sm"
                  >
                    {demoLocked ? 'Sign in to continue' : 'Demo test'}
                  </Link>
                ) : (
                  <span className="shrink-0 text-[11px] font-semibold uppercase tracking-[0.15em] text-soft">Coming soon</span>
                )}

                {fullTest ? (
                  <Link
                    to={loggedIn ? `/sarav/test/${fullTest.id}` : '/login'}
                    state={loggedIn ? undefined : { from: `/sarav/test/${fullTest.id}`, reason: 'auth-required' }}
                    aria-label={`Start the full practice test for ${e.name}`}
                    className="btn shrink-0 border border-main/30 px-4 py-2 text-sm text-main hover:bg-main/10"
                  >
                    Full test
                  </Link>
                ) : (
                  <span
                    aria-label={`Full practice test upcoming for ${e.name}`}
                    className="inline-flex shrink-0 items-center justify-center rounded-full border border-main/20 px-4 py-2 text-xs font-medium text-soft"
                  >
                    Upcoming
                  </span>
                )}
              </div>

              {isOpen && (
                <div id={`exam-${e.id}`} className="pb-10 md:pl-14">
                  <ExamDetails exam={e} />
                </div>
              )}
            </li>
          )
        })}
      </ul>
    </div>
  )
}