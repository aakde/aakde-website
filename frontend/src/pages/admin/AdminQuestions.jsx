import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { api } from '../../lib/api'
import useAuth from '../../hooks/useAuth'
import { DASH } from '../../components/ui'

const PAGE_SIZE = 15

const MONTHS = ['Not specified', 'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

const fmtProvenance = (r) =>
  [
    r.examName ?? '',
    `${r.year}${r.month ? ` ${MONTHS[r.month] ?? ''}` : ''}`,
    r.paperName ?? '',
  ]
    .filter(Boolean)
    .join(' · ')

const EMPTY_FORM = {
  id: null,
  text: '',
  topicId: '',
  examId: '',
  paperId: '',
  sourceCode: '',
  yearMonthPaperRows: [],
  examIds: [],
  paperIds: [],
  updatedAt: '',
  type: 'SINGLE_CHOICE',
  difficulty: 'MEDIUM',
  status: 'PUBLISHED',
  explanation: '',
  numericAnswer: '',
  numericTolerance: '0',
  exams: [],
  options: [
    { text: '', isCorrect: true },
    { text: '', isCorrect: false },
    { text: '', isCorrect: false },
    { text: '', isCorrect: false },
  ],
}

const ghostBtn = 'btn border border-main/30 px-4 py-2 text-sm text-main hover:bg-main/10'
const isMultiType = (type) => type === 'MULTIPLE_SELECT' || type === 'MSQ'
const isNumericType = (type) => type === 'NUMERICAL'

function topicOptions(topics) {
  const byId = new Map(topics.map((t) => [t.id, t]))
  return topics
    .map((t) => {
      const parts = [t.name]
      let p = t.parentId ? byId.get(t.parentId) : null
      for (let i = 0; p && i < 5; i++) {
        parts.unshift(p.name)
        p = p.parentId ? byId.get(p.parentId) : null
      }
      return { id: t.id, label: parts.join(' › ') }
    })
    .sort((a, b) => a.label.localeCompare(b.label))
}

function normalizeMathText(raw = '') {
  let s = String(raw)

  s = s.split('\\\\(').join('\\(')
  s = s.split('\\\\)').join('\\)')
  s = s.split('\\\\[').join('\\[')
  s = s.split('\\\\]').join('\\]')
  s = s.replace(/\\\\(?=[A-Za-z{}()[\]])/g, '\\')

  s = s.replace(/\\?\s*ight\b/g, '\\right')
  s = s.replace(/(\s|\\)\beq\b/g, '$1\\neq')
  s = s.replace(/(\s|\\)\bho\b/g, '$1\\rho')
  s = s.replace(/(?<![\\A-Za-z])forall(?![A-Za-z])/g, '\\forall')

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

function MathPreviewBox({ label, value, placeholder = 'Preview appears here…', minHeight = 'min-h-[42px]' }) {
  const previewRef = useRef(null)
  const trimmed = String(value ?? '').trim()

  useEffect(() => {
    const el = previewRef.current
    if (!el || !trimmed) return

    const timer = setTimeout(() => {
      typesetElement(el)
    }, 200)

    return () => clearTimeout(timer)
  }, [trimmed])

  return (
    <div className="grid gap-1 text-sm">
      <span className="text-xs font-medium text-soft">{label}</span>
      <div
        ref={previewRef}
        className={`flex items-center overflow-x-auto border ${DASH} bg-paper/60 px-3 py-2 text-sm ${minHeight}`}
      >
        {trimmed ? (
          <div key={trimmed} className="w-full leading-relaxed">
            <MathLineText text={trimmed} />
          </div>
        ) : (
          <span className="text-xs italic text-soft/70">{placeholder}</span>
        )}
      </div>
    </div>
  )
}

function TopicCombobox({
  value,
  onChange,
  options,
  placeholder = 'Search or pick a topic…',
  allowEmpty = false,
  emptyLabel = 'All topics',
  className = '',
}) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const wrapRef = useRef(null)

  const selected = useMemo(
    () => options.find((o) => o.id === value) ?? null,
    [options, value]
  )

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return options
    return options.filter((o) => o.label.toLowerCase().includes(q))
  }, [options, query])

  useEffect(() => {
    if (!open) return
    const onDocClick = (e) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) {
        setOpen(false)
      }
    }
    document.addEventListener('mousedown', onDocClick)
    return () => document.removeEventListener('mousedown', onDocClick)
  }, [open])

  const selectValue = (nextId) => {
    onChange(nextId)
    setQuery('')
    setOpen(false)
  }

  return (
    <div ref={wrapRef} className={`relative min-w-0 ${className}`}>
      <div className="flex items-center">
        <input
          type="text"
          value={open ? query : selected?.label ?? (allowEmpty ? emptyLabel : '')}
          placeholder={placeholder}
          onFocus={() => {
            setQuery('')
            setOpen(true)
          }}
          onChange={(e) => {
            setQuery(e.target.value)
            if (!open) setOpen(true)
          }}
          className={`w-full min-w-0 border ${DASH} bg-paper px-3 py-2 text-sm text-main`}
        />
        {allowEmpty && value && (
          <button
            type="button"
            onClick={() => selectValue('')}
            aria-label="Clear topic filter"
            className={`ml-1 border ${DASH} px-2 py-2 text-xs text-soft hover:text-main`}
          >
            ×
          </button>
        )}
      </div>

      {open && (
        <div
          role="listbox"
          className={`absolute z-30 mt-1 max-h-64 w-full overflow-y-auto border ${DASH} bg-paper shadow-lg`}
        >
          {allowEmpty && (
            <button
              type="button"
              onClick={() => selectValue('')}
              className={`block w-full px-3 py-2 text-left text-sm hover:bg-main/10 ${
                value === '' ? 'bg-main/10 font-semibold' : ''
              }`}
            >
              {emptyLabel}
            </button>
          )}
          {filtered.length === 0 ? (
            <div className="px-3 py-2 text-xs italic text-soft">No matching topics</div>
          ) : (
            filtered.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => selectValue(t.id)}
                className={`block w-full px-3 py-2 text-left text-sm hover:bg-main/10 ${
                  t.id === value ? 'bg-main/10 font-semibold' : ''
                }`}
              >
                {t.label}
              </button>
            ))
          )}
        </div>
      )}
    </div>
  )
}

export default function AdminQuestions() {
  const { logout } = useAuth()

  const [questions, setQuestions] = useState(null)
  const [topics, setTopics] = useState([])
  const [exams, setExams] = useState([])
  const [papers, setPapers] = useState([])
  const [totalQuestions, setTotalQuestions] = useState(0)
  const [search, setSearch] = useState('')
  const [topicFilter, setTopicFilter] = useState('')
  const [examFilter, setExamFilter] = useState('')
  const [copiedId, setCopiedId] = useState('')
  const [page, setPage] = useState(1)
  const [form, setForm] = useState(EMPTY_FORM)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const listRef = useRef(null)
  const listTopRef = useRef(null)
  const formRef = useRef(null)
  const reqSeqRef = useRef(0)
  const searchRef = useRef(search)
  const topicFilterRef = useRef(topicFilter)
  const examFilterRef = useRef(examFilter)
  const pageRef = useRef(page)

  searchRef.current = search
  topicFilterRef.current = topicFilter
  examFilterRef.current = examFilter
  pageRef.current = page

  const topicChoices = useMemo(() => topicOptions(topics), [topics])
  const papersByExam = useMemo(() => {
    const map = new Map()
    for (const p of papers) {
      const list = map.get(p.examId) ?? []
      list.push(p)
      map.set(p.examId, list)
    }
    return map
  }, [papers])

  const shownExams = useMemo(() => {
    if (form.examIds?.length) {
      const set = new Set(form.examIds)
      return exams.filter((e) => set.has(e.id))
    }
    return form.exams?.length ? form.exams : []
  }, [exams, form.examIds, form.exams])

  const copyQuestionId = (id) => {
    if (!id || !navigator?.clipboard) return
    navigator.clipboard
      .writeText(id)
      .then(() => {
        setCopiedId(id)
        setTimeout(() => setCopiedId((curr) => (curr === id ? '' : curr)), 1500)
      })
      .catch(() => {})
  }

  const handleError = useCallback(
    (err) => {
      if (err?.status === 401) Promise.resolve(logout()).catch(() => {})
      else setError(err?.payload?.error || err?.message || 'Request failed')
    },
    [logout]
  )

  const fetchQuestions = useCallback(
    async ({
      nextPage = 1,
      qVal = searchRef.current,
      tVal = topicFilterRef.current,
      eVal = examFilterRef.current,
    } = {}) => {
      const targetPage = Math.max(1, Number(nextPage) || 1)
      const seq = ++reqSeqRef.current
      setError('')

      try {
        const params = new URLSearchParams({
          page: String(targetPage),
          limit: String(PAGE_SIZE),
        })
        if (String(qVal ?? '').trim()) params.set('q', String(qVal).trim())
        if (tVal) params.set('topicId', tVal)
        if (eVal) params.set('examId', eVal)

        const data = await api(`/admin/questions?${params.toString()}`)
        if (seq !== reqSeqRef.current) return

        const list = Array.isArray(data?.questions) ? data.questions : []
        const rawTotal = data?.total
        const parsedTotal =
          rawTotal !== undefined && rawTotal !== null && rawTotal !== '' && !Number.isNaN(Number(rawTotal))
            ? Number(rawTotal)
            : list.length

        const computedPages = Math.max(1, Math.ceil(parsedTotal / PAGE_SIZE))
        const nextValidPage = Math.min(targetPage, computedPages)

        setQuestions(list)
        setTopics(Array.isArray(data?.topics) ? data.topics : [])
        setExams(Array.isArray(data?.exams) ? data.exams : [])
        setPapers(Array.isArray(data?.papers) ? data.papers : [])
        setTotalQuestions(parsedTotal)
        if (pageRef.current !== nextValidPage) {
          setPage(nextValidPage)
        }
        setForm((prev) => (prev.topicId ? prev : { ...prev, topicId: data?.topics?.[0]?.id || '' }))
      } catch (err) {
        if (seq !== reqSeqRef.current) return
        handleError(err)
        setQuestions((curr) => curr ?? [])
      }
    },
    [handleError]
  )

  const fetchRef = useRef(fetchQuestions)
  useEffect(() => {
    fetchRef.current = fetchQuestions
  })

  useEffect(() => {
    fetchRef.current({ nextPage: 1, qVal: '', tVal: '', eVal: '' })
    return () => {
      reqSeqRef.current += 1
    }
  }, [])

  const firstFilterRun = useRef(true)
  useEffect(() => {
    if (firstFilterRun.current) {
      firstFilterRun.current = false
      return
    }
    const timer = setTimeout(() => {
      fetchRef.current({ nextPage: 1, qVal: search, tVal: topicFilter, eVal: examFilter })
    }, 250)
    return () => clearTimeout(timer)
  }, [search, topicFilter, examFilter])

  const totalPages = Math.max(1, Math.ceil(totalQuestions / PAGE_SIZE))
  const visibleQuestions = questions ?? []

  useEffect(() => {
    typesetElement(listRef.current)
  }, [visibleQuestions])

  const goToPage = (nextPage) => {
    const targetPage = Math.max(1, Math.min(totalPages, nextPage))
    setPage(targetPage)
    fetchRef.current({ nextPage: targetPage, qVal: search, tVal: topicFilter, eVal: examFilter })
    requestAnimationFrame(() => {
      listTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    })
  }

  const startCreate = () => {
    setNotice('')
    setError('')
    setForm({ ...EMPTY_FORM, topicId: topics[0]?.id ?? '' })
  }

  const startEdit = (q) => {
    setNotice('')
    setError('')
    const paperIds = Array.isArray(q.paperIds)
      ? q.paperIds
      : q.paperId
        ? [q.paperId]
        : []
    const examIds = Array.isArray(q.examIds)
      ? q.examIds
      : [
          ...new Set([
            ...(q.examId ? [q.examId] : []),
            ...paperIds.map((pid) => papers.find((p) => p.id === pid)?.examId).filter(Boolean),
          ]),
        ]

    setForm({
      id: q.id,
      text: q.text ?? '',
      topicId: q.topicId ?? '',
      examId: q.examId ?? examIds[0] ?? '',
      paperId: q.paperId ?? paperIds[0] ?? '',
      examIds,
      paperIds,
      sourceCode: q.sourceCode ?? '',
      yearMonthPaperRows: (q.yearMonthPaperRows ?? []).map((r) => ({
        examId: r.examId,
        paperId: r.paperId ?? '',
        year: String(r.year ?? ''),
        month: String(r.month ?? 0),
      })),
      updatedAt: q.updatedAt ?? '',
      type: q.type ?? 'SINGLE_CHOICE',
      difficulty: q.difficulty ?? 'MEDIUM',
      status: q.status ?? 'PUBLISHED',
      explanation: q.explanation ?? '',
      numericAnswer: q.numericAnswer !== null && q.numericAnswer !== undefined ? String(q.numericAnswer) : '',
      numericTolerance:
        q.numericTolerance !== null && q.numericTolerance !== undefined ? String(q.numericTolerance) : '0',
      exams: Array.isArray(q.exams) ? q.exams : [],
      options:
        q.options?.length > 0
          ? q.options.map((o) => ({
              id: o.id,
              text: o.text ?? '',
              isCorrect: Boolean(o.isCorrect),
            }))
          : EMPTY_FORM.options,
    })
    formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  const changeType = (nextType) => {
    setForm((prev) => {
      if (nextType === 'SINGLE_CHOICE' || nextType === 'MCQ') {
        const firstCorrect = prev.options.findIndex((o) => o.isCorrect)
        const activeIdx = firstCorrect >= 0 ? firstCorrect : 0
        return {
          ...prev,
          type: nextType,
          options: prev.options.map((opt, i) => ({ ...opt, isCorrect: i === activeIdx })),
        }
      }
      return { ...prev, type: nextType }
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

  const addProvRow = () =>
    setForm((f) => ({
      ...f,
      yearMonthPaperRows: [
        ...f.yearMonthPaperRows,
        { examId: f.examIds[0] ?? '', paperId: '', year: '', month: '0' },
      ],
    }))

  const setProvRow = (idx, patch) =>
    setForm((f) => {
      const rows = f.yearMonthPaperRows.map((r, i) => (i === idx ? { ...r, ...patch } : r))
      const paperIds =
        patch.paperId && !f.paperIds.includes(patch.paperId) ? [...f.paperIds, patch.paperId] : f.paperIds
      return { ...f, yearMonthPaperRows: rows, paperIds, paperId: paperIds[0] ?? '' }
    })

  const removeProvRow = (idx) =>
    setForm((f) => ({ ...f, yearMonthPaperRows: f.yearMonthPaperRows.filter((_, i) => i !== idx) }))

  const handleSave = async (e) => {
    e.preventDefault()
    setSaving(true)
    setError('')
    setNotice('')
    try {
      const cleanedOptions = form.options
        .map((o, idx) => ({
          ...(o.id ? { id: o.id } : {}),
          text: String(o.text ?? '').trim(),
          isCorrect: Boolean(o.isCorrect),
          position: idx + 1,
        }))
        .filter((o) => o.text.length > 0)

      if (!isNumericType(form.type)) {
        if (cleanedOptions.length < 2) {
          setError('Please enter at least 2 non-empty options.')
          setSaving(false)
          return
        }
        if (!cleanedOptions.some((o) => o.isCorrect)) {
          setError('Please mark at least one option as the correct answer.')
          setSaving(false)
          return
        }
      }

      const provRows = form.yearMonthPaperRows.map((r) => ({
        examId: String(r.examId ?? '').trim(),
        paperId: r.paperId || null,
        year: Number(r.year),
        month: Number(r.month || 0),
      }))
      const badRow = provRows.find(
        (r) => !r.examId || !Number.isInteger(r.year) || r.year < 1950 || r.year > 2100
      )
      if (badRow) {
        setError('Each "Asked in" row needs an exam and a year between 1950 and 2100.')
        setSaving(false)
        return
      }
      const rowKeys = provRows.map((r) => `${r.examId}::${r.year}::${r.month}`)
      if (new Set(rowKeys).size !== rowKeys.length) {
        setError('Two "Asked in" rows have the same exam, year and month. Remove one.')
        setSaving(false)
        return
      }

      const payload = {
        text: String(form.text ?? '').trim(),
        topicId: form.topicId,
        examIds: form.examIds,
        paperIds: form.paperIds,
        sourceCode: String(form.sourceCode ?? '').trim(),
        yearMonthPaperRows: provRows,
        examId: form.examIds[0] || null,
        paperId: form.paperIds[0] || null,
        type: form.type,
        difficulty: form.difficulty,
        status: form.status,
        explanation: String(form.explanation ?? '').trim(),
        ...(form.id && form.updatedAt ? { updatedAt: form.updatedAt } : {}),
        ...(isNumericType(form.type)
          ? {
              numericAnswer: form.numericAnswer === '' ? null : Number(form.numericAnswer),
              numericTolerance: form.numericTolerance === '' ? 0 : Number(form.numericTolerance),
            }
          : { options: cleanedOptions }),
      }

      if (form.id) {
        const res = await api(`/admin/questions/${form.id}`, { method: 'PATCH', body: payload })
        setNotice('Question updated.')
        if (res?.question) {
          const saved = res.question
          setForm((prev) => ({
            ...prev,
            examId: saved.examId ?? '',
            paperId: saved.paperId ?? '',
            examIds: Array.isArray(saved.examIds) ? saved.examIds : prev.examIds,
            paperIds: Array.isArray(saved.paperIds) ? saved.paperIds : prev.paperIds,
            exams: Array.isArray(saved.exams) ? saved.exams : prev.exams,
            updatedAt: saved.updatedAt ?? prev.updatedAt,
            sourceCode: saved.sourceCode ?? '',
            yearMonthPaperRows: (saved.yearMonthPaperRows ?? []).map((r) => ({
              examId: r.examId,
              paperId: r.paperId ?? '',
              year: String(r.year ?? ''),
              month: String(r.month ?? 0),
            })),
          }))
        }
        await fetchRef.current({ nextPage: page, qVal: search, tVal: topicFilter, eVal: examFilter })
      } else {
        const res = await api('/admin/questions', { method: 'POST', body: payload })
        const saved = res?.question
        setNotice('Question created.')
        setForm({
          ...EMPTY_FORM,
          topicId: form.topicId,
          examId: saved?.examId ?? form.examIds[0] ?? '',
          paperId: saved?.paperId ?? form.paperIds[0] ?? '',
          examIds: Array.isArray(saved?.examIds) ? saved.examIds : form.examIds,
          paperIds: Array.isArray(saved?.paperIds) ? saved.paperIds : form.paperIds,
          exams: Array.isArray(saved?.exams) ? saved.exams : [],
          difficulty: form.difficulty,
        })
        setPage(1)
        await fetchRef.current({ nextPage: 1, qVal: search, tVal: topicFilter, eVal: examFilter })
      }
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
      setNotice(
        res.retired || res.archived
          ? 'Question retired (used in past attempts).'
          : 'Question deleted.'
      )
      if (form.id === id) startCreate()
      await fetchRef.current({ nextPage: page, qVal: search, tVal: topicFilter, eVal: examFilter })
    } catch (err) {
      handleError(err)
    }
  }

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight">Question Bank</h1>
          <p className="mt-1 text-soft">Create, edit, or remove questions, answers/explanations, and options.</p>
        </div>
        <button type="button" onClick={startCreate} className={ghostBtn}>New question</button>
      </div>

      {error && <p role="alert" className="mt-4 font-medium text-danger">{error}</p>}
      {notice && <p role="status" className="mt-4 font-medium text-success">{notice}</p>}

      <form ref={formRef} onSubmit={handleSave} className={`mt-6 border ${DASH} grid gap-5 p-6`}>
        <h2 className="font-display text-lg font-semibold">{form.id ? 'Edit Question' : 'Add Question'}</h2>

        <div className={`flex flex-wrap items-center justify-between gap-3 border-b ${DASH} pb-3 text-xs`}>
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-medium text-soft">Question ID:</span>
            {form.id ? (
              <>
                <code className="rounded bg-main/10 px-2 py-0.5 font-mono text-main">{form.id}</code>
                <button
                  type="button"
                  onClick={() => copyQuestionId(form.id)}
                  className="border border-main/30 px-2 py-0.5 text-[11px] text-main hover:bg-main/10"
                >
                  {copiedId === form.id ? 'Copied' : 'Copy ID'}
                </button>
              </>
            ) : (
              <span className="italic text-soft">Auto-generated on save</span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-medium text-soft">Exams:</span>
            {shownExams?.length > 0 ? (
              shownExams.map((ex) => (
                <span
                  key={ex.id}
                  className="rounded-full border border-main/25 bg-main/5 px-2.5 py-0.5 text-[11px] font-medium text-main"
                >
                  {ex.name}
                </span>
              ))
            ) : (
              <span className="text-soft">Shared bank (assigned via topic blueprint / tests)</span>
            )}
          </div>
        </div>

        <fieldset className="grid gap-3">
          <legend className="text-sm font-medium">Exams and papers</legend>
          {exams.map((ex) => {
            const exPapers = papersByExam.get(ex.id) ?? []
            const on = form.examIds.includes(ex.id)
            return (
              <div key={ex.id} className={`border ${DASH} p-3`}>
                <label className="flex items-center gap-2 text-sm font-medium">
                  <input
                    type="checkbox"
                    checked={on}
                    onChange={() =>
                      setForm((f) => {
                        const nextOn = !f.examIds.includes(ex.id)
                        const nextExamIds = nextOn
                          ? [...f.examIds, ex.id]
                          : f.examIds.filter((id) => id !== ex.id)
                        const dropPaperIds = new Set(exPapers.map((p) => p.id))
                        const nextPaperIds = nextOn
                          ? f.paperIds
                          : f.paperIds.filter((id) => !dropPaperIds.has(id))
                        return {
                          ...f,
                          examIds: nextExamIds,
                          paperIds: nextPaperIds,
                          examId: nextExamIds[0] ?? '',
                          paperId: nextPaperIds[0] ?? '',
                          yearMonthPaperRows: nextOn
                            ? f.yearMonthPaperRows
                            : f.yearMonthPaperRows.filter((r) => r.examId !== ex.id),
                        }
                      })
                    }
                  />
                  {ex.name}
                </label>
                {on && exPapers.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 pl-6 text-sm">
                    {exPapers.map((p) => (
                      <label key={p.id} className="flex items-center gap-1.5">
                        <input
                          type="checkbox"
                          checked={form.paperIds.includes(p.id)}
                          onChange={() =>
                            setForm((f) => {
                              const exists = f.paperIds.includes(p.id)
                              const nextPaperIds = exists
                                ? f.paperIds.filter((id) => id !== p.id)
                                : [...f.paperIds, p.id]
                              return {
                                ...f,
                                paperIds: nextPaperIds,
                                paperId: nextPaperIds[0] ?? '',
                                yearMonthPaperRows: exists
                                  ? f.yearMonthPaperRows.map((r) =>
                                      r.paperId === p.id ? { ...r, paperId: '' } : r
                                    )
                                  : f.yearMonthPaperRows,
                              }
                            })
                          }
                        />
                        {p.name}
                      </label>
                    ))}
                  </div>
                )}
              </div>
            )
          })}
        </fieldset>

        <fieldset className={`grid gap-3 border ${DASH} p-3`}>
          <legend className="px-1 text-sm font-medium">Asked in (year, month, paper)</legend>

          <label className="grid gap-1 text-sm md:max-w-xs">
            <span className="text-xs text-soft">Legacy source code (optional)</span>
            <input
              type="text"
              value={form.sourceCode}
              onChange={(e) => setForm({ ...form, sourceCode: e.target.value })}
              placeholder="e.g. ISS22061001"
              className={`border ${DASH} bg-paper px-3 py-2 font-mono text-sm`}
            />
          </label>

          {form.examIds.length === 0 && (
            <p className="text-xs text-soft">Tick at least one exam above to add where this question was asked.</p>
          )}

          {form.yearMonthPaperRows.map((row, idx) => {
            const rowPapers = papersByExam.get(row.examId) ?? []
            return (
              <div key={idx} className="grid items-end gap-2 md:grid-cols-[1fr_6rem_8rem_1fr_auto]">
                <label className="grid gap-1 text-xs text-soft">
                  Exam
                  <select
                    value={row.examId}
                    onChange={(e) => setProvRow(idx, { examId: e.target.value, paperId: '' })}
                    className={`border ${DASH} bg-paper px-2 py-2 text-sm text-main`}
                  >
                    {exams
                      .filter((ex) => form.examIds.includes(ex.id) || ex.id === row.examId)
                      .map((ex) => (
                        <option key={ex.id} value={ex.id}>{ex.name}</option>
                      ))}
                  </select>
                </label>
                <label className="grid gap-1 text-xs text-soft">
                  Year
                  <input
                    type="number"
                    min="1950"
                    max="2100"
                    value={row.year}
                    onChange={(e) => setProvRow(idx, { year: e.target.value })}
                    className={`border ${DASH} bg-paper px-2 py-2 text-sm text-main`}
                  />
                </label>
                <label className="grid gap-1 text-xs text-soft">
                  Month
                  <select
                    value={row.month}
                    onChange={(e) => setProvRow(idx, { month: e.target.value })}
                    className={`border ${DASH} bg-paper px-2 py-2 text-sm text-main`}
                  >
                    {MONTHS.map((m, i) => (
                      <option key={m} value={i}>{m}</option>
                    ))}
                  </select>
                </label>
                <label className="grid gap-1 text-xs text-soft">
                  Paper
                  <select
                    value={row.paperId}
                    onChange={(e) => setProvRow(idx, { paperId: e.target.value })}
                    className={`border ${DASH} bg-paper px-2 py-2 text-sm text-main`}
                  >
                    <option value="">Any / not specified</option>
                    {rowPapers.map((p) => (
                      <option key={p.id} value={p.id}>{p.name}</option>
                    ))}
                  </select>
                </label>
                <button type="button" onClick={() => removeProvRow(idx)} className={ghostBtn}>
                  Remove
                </button>
              </div>
            )
          })}

          <div>
            <button
              type="button"
              onClick={addProvRow}
              disabled={form.examIds.length === 0}
              className={`${ghostBtn} disabled:opacity-40`}
            >
              + Add year / month
            </button>
          </div>
        </fieldset>

        <div className="grid gap-4 md:grid-cols-4">
          <div className="grid min-w-0 gap-1 text-sm">
            <span>Topic</span>
            <TopicCombobox
              value={form.topicId}
              onChange={(topicId) => setForm((prev) => ({ ...prev, topicId }))}
              options={topicChoices}
              placeholder="Search topic…"
            />
          </div>

          <label className="grid min-w-0 gap-1 text-sm">
            <span>Type</span>
            <select
              value={form.type}
              onChange={(e) => changeType(e.target.value)}
              className={`w-full min-w-0 border ${DASH} bg-paper px-3 py-2`}
            >
              <option value="SINGLE_CHOICE">MCQ (Single Choice)</option>
              <option value="MULTIPLE_SELECT">MSQ (Multiple Select)</option>
              <option value="NUMERICAL">NUMERICAL</option>
            </select>
          </label>

          <label className="grid min-w-0 gap-1 text-sm">
            <span>Difficulty</span>
            <select
              value={form.difficulty}
              onChange={(e) => setForm({ ...form, difficulty: e.target.value })}
              className={`w-full min-w-0 border ${DASH} bg-paper px-3 py-2`}
            >
              <option value="EASY">EASY</option>
              <option value="MEDIUM">MEDIUM</option>
              <option value="HARD">HARD</option>
            </select>
          </label>

          <label className="grid min-w-0 gap-1 text-sm">
            <span>Status</span>
            <select
              value={form.status}
              onChange={(e) => setForm({ ...form, status: e.target.value })}
              className={`w-full min-w-0 border ${DASH} bg-paper px-3 py-2`}
            >
              <option value="PUBLISHED">PUBLISHED</option>
              <option value="DRAFT">DRAFT</option>
              <option value="RETIRED">RETIRED</option>
            </select>
          </label>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <label className="grid gap-1 text-sm">
            <span>Question Text (use \(...\) or $$...$$ for LaTeX)</span>
            <textarea
              rows={4}
              required
              value={form.text}
              onChange={(e) => setForm({ ...form, text: e.target.value })}
              placeholder="e.g. Find the value of $$\int_0^1 x^2\,dx$$"
              className={`border ${DASH} bg-paper p-3 font-mono text-sm`}
            />
          </label>

          <MathPreviewBox
            label="LaTeX Formatted Question"
            value={form.text}
            placeholder="Formatted question preview will appear here…"
            minHeight="min-h-[106px]"
          />
        </div>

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
          <div className="grid gap-3">
            <span className="text-sm font-medium">Options (check correct answer)</span>
            {form.options.map((opt, idx) => (
              <div key={idx} className="grid items-start gap-3 md:grid-cols-2">
                <div className="grid gap-1">
                  <span className="text-xs text-soft">Option {idx + 1}</span>
                  <div className="flex items-center gap-2.5">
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
                      className={`flex-1 border ${DASH} bg-paper px-3 py-2 font-mono text-sm`}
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
                </div>

                <MathPreviewBox
                  label={`LaTeX Formatted Option ${idx + 1}`}
                  value={opt.text}
                  placeholder={`Option ${idx + 1} preview…`}
                />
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

        <div className="grid gap-4 md:grid-cols-2">
          <label className="grid gap-1 text-sm">
            <span>Answer Explanation / Solution (optional)</span>
            <textarea
              rows={3}
              value={form.explanation}
              onChange={(e) => setForm({ ...form, explanation: e.target.value })}
              placeholder="Step-by-step solution with LaTeX…"
              className={`border ${DASH} bg-paper p-3 font-mono text-sm`}
            />
          </label>

          <MathPreviewBox
            label="LaTeX Formatted Explanation"
            value={form.explanation}
            placeholder="Formatted solution preview will appear here…"
            minHeight="min-h-[82px]"
          />
        </div>

        <div className="flex gap-3">
          <button type="submit" disabled={saving} className="btn btn-primary px-5 py-2 text-sm">
            {saving ? 'Saving…' : form.id ? 'Update Question' : 'Create Question'}
          </button>
          {form.id && (
            <button type="button" onClick={startCreate} className={ghostBtn}>Cancel Edit</button>
          )}
        </div>
      </form>

      <div ref={listTopRef} className="mt-8 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <input
            type="search"
            placeholder="Search ID, text, topic, exam or source code…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className={`w-64 border ${DASH} bg-paper px-3 py-2 text-sm`}
          />
          <select
            value={examFilter}
            onChange={(e) => setExamFilter(e.target.value)}
            className={`border ${DASH} bg-paper px-3 py-2 text-sm`}
          >
            <option value="">All exams</option>
            {exams.map((ex) => (
              <option key={ex.id} value={ex.id}>{ex.name}</option>
            ))}
          </select>
          <TopicCombobox
            value={topicFilter}
            onChange={(nextTopicId) => setTopicFilter(nextTopicId)}
            options={topicChoices}
            allowEmpty
            emptyLabel="All topics"
            placeholder="Filter by topic…"
            className="w-60"
          />
          <button
            type="button"
            onClick={() => {
              setPage(1)
              fetchRef.current({ nextPage: 1, qVal: search, tVal: topicFilter, eVal: examFilter })
            }}
            className={ghostBtn}
          >
            Filter
          </button>
          {(search || topicFilter || examFilter) && (
            <button
              type="button"
              onClick={() => {
                setSearch('')
                setTopicFilter('')
                setExamFilter('')
                setPage(1)
                fetchRef.current({ nextPage: 1, qVal: '', tVal: '', eVal: '' })
              }}
              className={ghostBtn}
            >
              Reset
            </button>
          )}
        </div>
        {questions !== null && (
          <p className="text-sm text-soft">
            Showing {visibleQuestions.length} of {totalQuestions} questions
          </p>
        )}
      </div>

      <div ref={listRef} className="mt-6 grid gap-4">
        {questions === null && <p className="text-soft">Loading questions…</p>}
        {visibleQuestions.map((q) => (
          <article key={`${q.id}-${q.updatedAt}`} className={`border ${DASH} p-5`}>
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex flex-wrap items-center gap-2 font-semibold uppercase">
                <span>{q.topicName} · {q.type} · {q.difficulty}</span>
                <span className="text-soft">•</span>
                <code className="font-mono font-normal lowercase text-soft">{q.id}</code>
                <button
                  type="button"
                  onClick={() => copyQuestionId(q.id)}
                  className="border border-main/25 px-1.5 py-0.5 text-[10px] font-medium uppercase text-main hover:bg-main/10"
                >
                  {copiedId === q.id ? 'Copied' : 'Copy'}
                </button>
              </div>
              <span className="font-semibold uppercase">{q.status}</span>
            </div>

            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              {(q.exams ?? []).length > 0 ? (
                q.exams.map((ex) => (
                  <span
                    key={ex.id}
                    className="rounded-full border border-main/20 bg-main/5 px-2.5 py-0.5 text-[11px] font-medium text-main"
                  >
                    {ex.name}
                  </span>
                ))
              ) : (
                <span className="text-xs italic text-soft">Unassigned to any exam test/blueprint</span>
              )}
            </div>

            {((q.yearMonthPaperRows ?? []).length > 0 || q.sourceCode) && (
              <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px]">
                {(q.yearMonthPaperRows ?? []).map((r) => (
                  <span
                    key={`${r.examId}-${r.year}-${r.month}`}
                    className="rounded border border-main/20 px-2 py-0.5 text-main"
                  >
                    {fmtProvenance(r)}
                  </span>
                ))}
                {q.sourceCode && (
                  <code className="rounded bg-main/10 px-2 py-0.5 font-mono text-soft">{q.sourceCode}</code>
                )}
              </div>
            )}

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

      {totalPages > 1 && (
        <div className="mt-6 flex items-center justify-between gap-4">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => goToPage(page - 1)}
            className={ghostBtn}
          >
            Previous page
          </button>
          <span className="text-sm text-soft">
            Page {page} of {totalPages}
          </span>
          <button
            type="button"
            disabled={page >= totalPages}
            onClick={() => goToPage(page + 1)}
            className={ghostBtn}
          >
            Next page
          </button>
        </div>
      )}
    </>
  )
}