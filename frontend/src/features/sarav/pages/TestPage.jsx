import { useEffect, useMemo, useState } from 'react'
import { Link, Navigate, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import Instructions from '../components/Instructions'
import TestRunner from '../components/TestRunner'
import Result from '../components/Result'
import { scoreTest } from '../lib/scoring'
import { buildTest, configFromParams } from '../lib/buildTest'
import { getTest, saveAttempt, startTest, submitAttempt } from '../testsApi'
import { canTakeDemo, isLoggedIn, markFreeDemoUsed } from '../../../lib/access'
import logo from '../../../assets/aakde_logo.png'

function isDynamicBlueprintTest(t) {
  return Boolean(t?.hasBlueprint || t?.access === 'PAID' || /-full-/.test(String(t?.id ?? '')))
}

/* One page, three steps: instructions -> test -> result */
export default function TestPage() {
  const { id } = useParams()
  const [sp] = useSearchParams()
  const navigate = useNavigate()
  const location = useLocation()

  // undefined = still loading, null = not found
  const [base, setBase] = useState(undefined)
  const [sessionTest, setSessionTest] = useState(null)
  const [attemptId, setAttemptId] = useState(null)
  const [starting, setStarting] = useState(false)
  const [startError, setStartError] = useState('')

  useEffect(() => {
    let live = true
    setBase(undefined)
    setSessionTest(null)
    setAttemptId(null)
    setStartError('')
    getTest(id).then((t) => {
      if (!live) return
      const valid = t && (t.questions?.length || isDynamicBlueprintTest(t))
      setBase(valid ? t : null)
    })
    return () => { live = false }
  }, [id])

  // The version of the test the student chose (questions and time come from the URL)
  const query = sp.toString()
  const config = useMemo(() => configFromParams(sp), [query]) // eslint-disable-line react-hooks/exhaustive-deps
  const test = useMemo(() => {
    if (sessionTest) return sessionTest
    if (!base) return null
    if (!base.questions?.length && isDynamicBlueprintTest(base)) {
      return {
        ...base,
        questions: [],
        duration: base.duration ?? 120,
      }
    }
    return buildTest(base, config)
  }, [base, sessionTest, config])

  const [step, setStep] = useState('instructions')
  const [outcome, setOutcome] = useState(null)
  const [round, setRound] = useState(0) // changes on every attempt so the test starts fresh

  if (base === undefined) {
    return (
      <main data-theme="light" className="grid min-h-svh place-items-center bg-paper p-6 text-main">
        <p role="status" className="text-soft">Loading test…</p>
      </main>
    )
  }

  if (!test) {
    return (
      <main data-theme="light" className="grid min-h-svh place-items-center bg-paper p-6 text-center text-main">
        <div>
          <h1 className="text-3xl font-semibold">Test not found</h1>
          <Link to="/services/sarav" className="btn btn-primary mt-8">Back to SARAV</Link>
        </div>
      </main>
    )
  }

  // A guest gets one free demo per exam. Any later attempt goes to sign in.
  // Only checked on the instructions step, so a test in progress or its result is never interrupted.
  if (step === 'instructions' && !isDynamicBlueprintTest(test) && !canTakeDemo(test.exam)) {
    return <Navigate to="/login" replace state={{ from: location.pathname, reason: 'demo-limit' }} />
  }

  const submit = async (responses, timeTaken) => {
    const localResult = scoreTest(test, responses)
    let finalResult = localResult

    if (attemptId) {
      try {
        const serverGraded = await submitAttempt(attemptId, responses)
        finalResult = {
          ...localResult,
          score: Number(serverGraded.score ?? localResult.score),
          maxScore: Number(serverGraded.maxScore ?? localResult.maxScore),
          correctCount: serverGraded.correctCount,
          wrongCount: serverGraded.wrongCount,
          skippedCount: serverGraded.skippedCount,
        }
      } catch (err) {
        console.error('Server attempt submit failed, using local summary:', err)
      }
    }

    await saveAttempt({
      attemptId: attemptId ?? undefined,
      testId: test.id,
      score: finalResult.score,
      maxScore: finalResult.maxScore,
      timeTaken,
      date: new Date().toISOString(),
    })
    setOutcome({ responses, result: finalResult, timeTaken })
    setStep('result')
    window.scrollTo({ top: 0 })
  }

  const exit = () => {
    if (window.confirm('Leave the test? Your answers will be lost.')) navigate('/services/sarav')
  }

  const start = async () => {
    setStartError('')
    if (isDynamicBlueprintTest(test)) {
      if (!isLoggedIn()) {
        navigate('/login', { replace: true, state: { from: location.pathname, reason: 'auth-required' } })
        return
      }
      setStarting(true)
      try {
        const started = await startTest(test.id)
        setAttemptId(started.attemptId)
        setSessionTest(buildTest(started, config))
        setStep('running')
        window.scrollTo({ top: 0 })
      } catch (err) {
        if (err?.status === 401) {
          navigate('/login', { replace: true, state: { from: location.pathname, reason: 'auth-required' } })
          return
        }
        setStartError(err?.payload?.error || err?.message || 'Could not start test.')
      } finally {
        setStarting(false)
      }
      return
    }

    if (!isLoggedIn()) markFreeDemoUsed(test.exam) // the free chance is used when the test begins
    setStep('running')
    window.scrollTo({ top: 0 })
  }

  const retake = () => {
    setAttemptId(null)
    setSessionTest(null)
    setOutcome(null)
    setRound((r) => r + 1)
    setStep('instructions')
    window.scrollTo({ top: 0 })
  }

  const isRunning = step === 'running'

  return (
    <div data-theme="light" className={`bg-paper text-main ${isRunning ? 'flex h-dvh flex-col overflow-hidden' : 'min-h-svh'}`}>
      <header data-theme="dark" className="shrink-0 bg-navy text-main">
        <div className={`wrap flex items-center justify-between gap-4 ${isRunning ? 'h-14' : 'h-18'}`}>
          <img src={logo} alt="AAKDE" className={isRunning ? 'h-8 w-auto' : 'h-10 w-auto'} />
          <p className="hidden truncate font-display text-sm font-semibold sm:block">{test.title}</p>
          {isRunning ? (
            <button type="button" onClick={exit} className="text-sm text-main/70 transition hover:text-main">Exit test</button>
          ) : (
            <Link to="/services/sarav" className="text-sm text-main/70 transition hover:text-main">Back to SARAV</Link>
          )}
        </div>
      </header>

      <main className={`wrap ${isRunning ? 'min-h-0 flex-1 overflow-hidden py-3 md:py-4' : 'py-10 md:py-14'}`}>
        {step === 'instructions' && (
          <>
            <Instructions test={test} onStart={start} />
            {starting && <p role="status" className="mt-4 text-sm text-soft">Preparing weighted questions…</p>}
            {startError && <p role="alert" className="mt-4 text-sm text-red-600">{startError}</p>}
          </>
        )}
        {step === 'running' && <TestRunner key={round} test={test} onSubmit={submit} />}
        {step === 'result' && <Result test={test} {...outcome} onRetake={retake} />}
      </main>
    </div>
  )
}