import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, Navigate, useLocation } from 'react-router-dom'
import { api } from '../../lib/api'
import useAuth from '../../hooks/useAuth'
import { DASH } from '../../components/ui'
import logo from '../../assets/aakde_logo.png'

const EMPTY_FORM = {
  id: null,
  text: '',
  topicId: '',
  type: 'SINGLE_CHOICE',
  difficulty: 'MEDIUM',
  status: 'PUBLISHED',
  explanation: '',
  numericAnswer: '',
  numericTolerance: '0',
  options: [
    { text: '', isCorrect: true },
    { text: '', isCorrect: false },
    { text: '', isCorrect: false },
    { text: '', isCorrect: false },
  ],
}

const ghostBtn = 'btn border border-main/30 px-4 py-2 text-sm text-main hover:bg-main/10'
const isMultiType = (type) => type === 'MSQ' || type === 'MULTIPLE_CHOICE'
const isNumericType = (type) => type === 'NUMERICAL'

function normalizeMathText(raw = '') {
  let s = String(raw)

  // Unescape double-escaped delimiters and backslashes
  s = s.split('\\\\(').join('\\(')
  s = s.split('\\\\)').join('\\)')
  s = s.split('\\\\[').join('\\[')
  s = s.split('\\\\]').join('\\]')
  s = s.replace(/\\\\(?=[A-Za-z{}()[\]])/g, '\\')

  // Repair mangled LaTeX commands from stripped control characters (\r, \n)
  s = s.replace(/\\?\s*ight\b/g, '\\right')
  s = s.replace(/(\s|\\)\beq\b/g, '$1\\neq')
  s = s.replace(/(\s|\\)\bho\b/g, '$1\\rho')
  s = s.replace(/(\s|\\)\bforall\b/g, '$1\\forall')

  // Collapse newlines inside math blocks so LaTeX stays intact
  s = s.replace(/(\\\(|\\\[)([\s\S]*?)(\\\)|\\\])/g, (_, open, body, close) => {
    const cleanBody = body.replace(/[\r\n]+/g, ' ').trim()
    return `${open}${cleanBody}${close}`
  })

  return s
}

function MathLineText({ text }) {
  const lines = normalizeMathText(text).split(/<br\s*\/?>/i)
  return (
    <>
      {lines.map((line, idx) => (
        <span key={idx}>
          {idx > 0 && <br />}
          {line}
        </span>
      ))}
    </>
  )
}

function typesetElement(el) {
  const mj = window.MathJax
  if (!el || !mj) return

  if (typeof mj.typesetClear === 'function') {
    mj.typesetClear([el])
  }
  if (typeof mj.typesetPromise === 'function') {
    mj.typesetPromise([el]).catch(() => {})
  } else if (typeof mj.typeset === 'function') {
    mj.typeset([el])
  }
}

export default function AdminQuestions() {
  const { user, isLoggedIn, ready, logout } = useAuth()
  const location = useLocation()
  const allowed = user?.role === 'ADMIN' || user?.role === 'STAFF'

  const [questions, setQuestions] = useState(null)
  const [topics, setTopics] = useState([])
  const [search, setSearch] = useState('')
  const [topicFilter, setTopicFilter] = useState('')
  const [form, setForm] = useState(EMPTY_FORM)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const listRef = useRef(null)

  const handleError = useCallback(
    (err) => {
      if (err.status === 401) Promise.resolve(logout()).catch(() => {})
      else setError(err.message || 'Request failed')
    },
    [logout]
  )

  const load = useCallback(async () => {
    setError('')
    try {
      const params = new URLSearchParams()
      if (search.trim()) params.set('q', search.trim())
      if (topicFilter) params.set('topicId', topicFilter)
      const qs = params.toString()
      const data = await api(`/admin/questions${qs ? `?${qs}` : ''}`)
      setQuestions(data.questions ?? [])
      setTopics(data.topics ?? [])
      setForm((prev) => ({
        ...prev,
        topicId: prev.topicId || data.topics?.[0]?.id || '',
      }))
    } catch (err) {
      handleError(err)
      setQuestions((curr) => curr ?? [])
    }
  }, [handleError, search, topicFilter])

  useEffect(() => {
    if (ready && allowed) load()
  }, [ready, allowed, load])

  useEffect(() => {
    typesetElement(listRef.current)
  }, [questions])

  const startCreate = () => {
    setNotice('')
    setError('')
    setForm({ ...EMPTY_FORM, topicId: topics[0]?.id ?? '' })
  }

  const startEdit = (q) => {
    setNotice('')
    setError('')
    setForm({
      id: q.id,
      text: normalizeMathText(q.text ?? ''),
      topicId: q.topicId ?? '',
      type: q.type ?? 'SINGLE_CHOICE',
      difficulty: q.difficulty ?? 'MEDIUM',
      status: q.status ?? 'PUBLISHED',
      explanation: normalizeMathText(q.explanation ?? ''),
      numericAnswer: q.numericAnswer ?? '',
      numericTolerance: q.numericTolerance ?? '0',
      options:
        q.options?.length > 0
          ? q.options.map((o) => ({
              id: o.id,
              text: normalizeMathText(o.text ?? ''),
              isCorrect: Boolean(o.isCorrect),
            }))
          : EMPTY_FORM.options,
    })
  }

  const toggleCorrect = (idx) => {
    setForm((prev) => ({
      ...prev,
      options: prev.options.map((opt, i) => {
        if (!isMultiType(prev.type)) return { ...opt, isCorrect: i === idx }
        return i === idx ? { ...opt, isCorrect: !opt.isCorrect } : opt
      }),
    }))
  }

  const handleSave = async (e) => {
    e.preventDefault()
    setSaving(true)
    setError('')
    setNotice('')
    try {
      const payload = {
        text: form.text,
        topicId: form.topicId,
        type: form.type,
        difficulty: form.difficulty,
        status: form.status,
        explanation: form.explanation,
        ...(isNumericType(form.type)
          ? { numericAnswer: form.numericAnswer, numericTolerance: form.numericTolerance }
          : {
              options: form.options.map((o, idx) => ({
                ...(o.id ? { id: o.id } : {}),
                text: o.text,
                isCorrect: Boolean(o.isCorrect),
                position: idx + 1,
              })),
            }),
      }

      if (form.id) {
        await api(`/admin/questions/${form.id}`, { method: 'PATCH', body: payload })
        setNotice('Question updated.')
      } else {
        await api('/admin/questions', { method: 'POST', body: payload })
        setNotice('Question created.')
        setForm({ ...EMPTY_FORM, topicId: form.topicId })
      }
      await load()
    } catch (err) {
      handleError(err)
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async (id) => {
    setError('')
    setNotice('')
    try {
      const res = await api(`/admin/questions/${id}`, { method: 'DELETE' })
      setNotice(res.archived ? 'Question archived (used in past attempts).' : 'Question deleted.')
      if (form.id === id) startCreate()
      await load()
    } catch (err) {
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
          <p className="mt-3 text-soft">This page is for AAKDE staff.</p>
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
          <p className="font-display text-sm font-semibold">Admin · Questions</p>
          <div className="flex items-center gap-5 text-sm">
            <Link to="/admin" className="text-main/70 transition hover:text-main">Enquiries</Link>
            <Link to="/" className="text-main/70 transition hover:text-main">Website</Link>
            <button type="button" onClick={logout} className="text-main/70 transition hover:text-main">Log out</button>
          </div>
        </div>
      </header>

      <main className="wrap py-10">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-3xl font-semibold tracking-tight">Question Bank</h1>
            <p className="mt-1 text-soft">Create, edit, or remove questions, answers/explanations, and options.</p>
          </div>
          <button type="button" onClick={startCreate} className={ghostBtn}>New question</button>
        </div>

        {error && <p role="alert" className="mt-4 font-medium text-danger">{error}</p>}
        {notice && <p role="status" className="mt-4 font-medium text-success">{notice}</p>}

        <form onSubmit={handleSave} className={`mt-6 border ${DASH} grid gap-4 p-6`}>
          <h2 className="font-display text-lg font-semibold">{form.id ? 'Edit Question' : 'Add Question'}</h2>

          <div className="grid gap-4 md:grid-cols-4">
            <label className="grid gap-1 text-sm">
              <span>Topic</span>
              <select
                value={form.topicId}
                onChange={(e) => setForm({ ...form, topicId: e.target.value })}
                className={`border ${DASH} bg-paper px-3 py-2`}
              >
                {topics.map((t) => (
                  <option key={t.id} value={t.id}>{t.name}</option>
                ))}
              </select>
            </label>

            <label className="grid gap-1 text-sm">
              <span>Type</span>
              <select
                value={form.type}
                onChange={(e) => setForm({ ...form, type: e.target.value })}
                className={`border ${DASH} bg-paper px-3 py-2`}
              >
                <option value="SINGLE_CHOICE">SINGLE_CHOICE</option>
                <option value="MULTIPLE_CHOICE">MULTIPLE_CHOICE</option>
                <option value="MCQ">MCQ (Single correct)</option>
                <option value="MSQ">MSQ (Multiple correct)</option>
                <option value="NUMERICAL">NUMERICAL</option>
              </select>
            </label>

            <label className="grid gap-1 text-sm">
              <span>Difficulty</span>
              <select
                value={form.difficulty}
                onChange={(e) => setForm({ ...form, difficulty: e.target.value })}
                className={`border ${DASH} bg-paper px-3 py-2`}
              >
                <option value="EASY">EASY</option>
                <option value="MEDIUM">MEDIUM</option>
                <option value="HARD">HARD</option>
              </select>
            </label>

            <label className="grid gap-1 text-sm">
              <span>Status</span>
              <select
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value })}
                className={`border ${DASH} bg-paper px-3 py-2`}
              >
                <option value="PUBLISHED">PUBLISHED</option>
                <option value="DRAFT">DRAFT</option>
                <option value="ARCHIVED">ARCHIVED</option>
              </select>
            </label>
          </div>

          <label className="grid gap-1 text-sm">
            <span>Question Text</span>
            <textarea
              rows={3}
              required
              value={form.text}
              onChange={(e) => setForm({ ...form, text: e.target.value })}
              className={`border ${DASH} bg-paper p-3`}
            />
          </label>

          {isNumericType(form.type) ? (
            <div className="grid gap-4 md:grid-cols-2">
              <label className="grid gap-1 text-sm">
                <span>Correct Numeric Answer</span>
                <input
                  type="number"
                  step="any"
                  required
                  value={form.numericAnswer}
                  onChange={(e) => setForm({ ...form, numericAnswer: e.target.value })}
                  className={`border ${DASH} bg-paper px-3 py-2`}
                />
              </label>
              <label className="grid gap-1 text-sm">
                <span>Tolerance (+/-)</span>
                <input
                  type="number"
                  step="any"
                  value={form.numericTolerance}
                  onChange={(e) => setForm({ ...form, numericTolerance: e.target.value })}
                  className={`border ${DASH} bg-paper px-3 py-2`}
                />
              </label>
            </div>
          ) : (
            <div className="grid gap-2">
              <span className="text-sm font-medium">Options (check correct answer)</span>
              {form.options.map((opt, idx) => (
                <div key={idx} className="flex items-center gap-3">
                  <input
                    type={isMultiType(form.type) ? 'checkbox' : 'radio'}
                    name="correctOption"
                    checked={Boolean(opt.isCorrect)}
                    onChange={() => toggleCorrect(idx)}
                  />
                  <input
                    type="text"
                    placeholder={`Option ${idx + 1}`}
                    value={opt.text}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        options: prev.options.map((o, i) => (i === idx ? { ...o, text: e.target.value } : o)),
                      }))
                    }
                    className={`flex-1 border ${DASH} bg-paper px-3 py-2 text-sm`}
                  />
                  {form.options.length > 2 && (
                    <button
                      type="button"
                      onClick={() =>
                        setForm((prev) => ({
                          ...prev,
                          options: prev.options.filter((_, i) => i !== idx),
                        }))
                      }
                      className={ghostBtn}
                    >
                      Remove
                    </button>
                  )}
                </div>
              ))}
              <div>
                <button
                  type="button"
                  onClick={() =>
                    setForm((prev) => ({
                      ...prev,
                      options: [...prev.options, { text: '', isCorrect: false }],
                    }))
                  }
                  className={ghostBtn}
                >
                  + Add option
                </button>
              </div>
            </div>
          )}

          <label className="grid gap-1 text-sm">
            <span>Answer Explanation / Solution (optional)</span>
            <textarea
              rows={2}
              value={form.explanation}
              onChange={(e) => setForm({ ...form, explanation: e.target.value })}
              className={`border ${DASH} bg-paper p-3`}
            />
          </label>

          <div className="flex gap-3">
            <button type="submit" disabled={saving} className="btn btn-primary px-5 py-2 text-sm">
              {saving ? 'Saving…' : form.id ? 'Update Question' : 'Create Question'}
            </button>
            {form.id && (
              <button type="button" onClick={startCreate} className={ghostBtn}>Cancel Edit</button>
            )}
          </div>
        </form>

        <div className="mt-8 flex flex-wrap gap-3">
          <input
            type="search"
            placeholder="Search question text or topic…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className={`border ${DASH} bg-paper px-3 py-2 text-sm`}
          />
          <select
            value={topicFilter}
            onChange={(e) => setTopicFilter(e.target.value)}
            className={`border ${DASH} bg-paper px-3 py-2 text-sm`}
          >
            <option value="">All topics</option>
            {topics.map((t) => (
              <option key={t.id} value={t.id}>{t.name}</option>
            ))}
          </select>
          <button type="button" onClick={load} className={ghostBtn}>Filter</button>
        </div>

        <div ref={listRef} className="mt-6 grid gap-4">
          {questions === null && <p className="text-soft">Loading questions…</p>}
          {questions?.map((q) => (
            <article key={q.id} className={`border ${DASH} p-5`}>
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold uppercase">
                <span>{q.topicName} · {q.type} · {q.difficulty}</span>
                <span>{q.status}</span>
              </div>
              <p className="mt-2 font-medium">
                <MathLineText text={q.text} />
              </p>
              {isNumericType(q.type) ? (
                <p className="mt-2 text-sm text-soft">
                  Answer: <strong>{q.numericAnswer}</strong> (±{q.numericTolerance ?? 0})
                </p>
              ) : (
                <ul className="mt-2 grid gap-1 text-sm">
                  {(q.options ?? []).map((o) => (
                    <li key={o.id} className={o.isCorrect ? 'font-semibold text-success' : 'text-soft'}>
                      {o.isCorrect ? '✓ ' : '• '}
                      <MathLineText text={o.text} />
                    </li>
                  ))}
                </ul>
              )}
              {q.explanation && (
                <p className="mt-2 text-sm text-soft">
                  Explanation: <MathLineText text={q.explanation} />
                </p>
              )}
              <div className="mt-4 flex gap-3">
                <button type="button" onClick={() => startEdit(q)} className={ghostBtn}>Edit</button>
                <button type="button" onClick={() => handleDelete(q.id)} className={ghostBtn}>Delete</button>
              </div>
            </article>
          ))}
        </div>
      </main>
    </div>
  )
}