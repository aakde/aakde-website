import { useState } from 'react'
import { DASH } from '../../../components/ui'
import { submitNps } from '../testsApi'

const ghostBtn = 'btn border border-main/30 text-main hover:bg-main/10'

export default function NpsPrompt({ attemptId }) {
  const [score, setScore] = useState(null)
  const [comment, setComment] = useState('')
  const [status, setStatus] = useState('idle') // idle | sending | done | dismissed
  const [error, setError] = useState('')

  if (!attemptId || status === 'dismissed') return null

  if (status === 'done') {
    return (
      <section className={`border ${DASH} p-6`} role="status">
        <p className="font-semibold">Thank you for your feedback.</p>
      </section>
    )
  }

  const send = async () => {
    if (score === null) return
    setError('')
    setStatus('sending')
    try {
      await submitNps(attemptId, { score, comment })
      setStatus('done')
    } catch (err) {
      if (err?.status === 409 && err?.payload?.error === 'NPS_ALREADY_SUBMITTED') {
        setStatus('done')
        return
      }
      setError(err?.payload?.error || err?.message || 'Could not send feedback. Please try again.')
      setStatus('idle')
    }
  }

  return (
    <section className={`border ${DASH} p-6`} aria-labelledby="nps-heading">
      <h2 id="nps-heading" className="text-xl font-semibold">
        How likely are you to recommend SARAV to a friend or colleague?
      </h2>

      <div role="radiogroup" aria-labelledby="nps-heading" className="mt-5 grid grid-cols-6 gap-2 sm:grid-cols-11">
        {Array.from({ length: 11 }, (_, i) => {
          const selected = score === i
          return (
            <button
              key={i}
              type="button"
              role="radio"
              aria-checked={selected}
              onClick={() => setScore(i)}
              className={`grid h-10 place-items-center border text-sm font-semibold transition-colors ${
                selected
                  ? 'border-primary bg-primary text-white'
                  : `${DASH} hover:bg-main/10`
              }`}
            >
              {i}
            </button>
          )
        })}
      </div>

      <div className="mt-2 flex justify-between text-xs text-soft">
        <span>Not at all likely</span>
        <span>Extremely likely</span>
      </div>

      {score !== null && (
        <div className="mt-5">
          <label htmlFor="nps-comment" className="mb-2 block text-sm text-soft">
            {score >= 9
              ? 'What did you like most? (optional)'
              : score >= 7
                ? 'What could we do better? (optional)'
                : 'What went wrong, and how can we improve? (optional)'}
          </label>
          <textarea
            id="nps-comment"
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            maxLength={1000}
            rows={3}
            className={`w-full border ${DASH} bg-transparent p-3 text-sm`}
          />
        </div>
      )}

      {error && <p role="alert" className="mt-3 text-sm font-medium text-danger">{error}</p>}

      <div className="mt-5 flex flex-wrap gap-3">
        <button
          type="button"
          className="btn btn-primary"
          disabled={score === null || status === 'sending'}
          onClick={send}
        >
          {status === 'sending' ? 'Sending…' : 'Send feedback'}
        </button>
        <button type="button" className={ghostBtn} disabled={status === 'sending'} onClick={() => setStatus('dismissed')}>
          Skip
        </button>
      </div>
    </section>
  )
}