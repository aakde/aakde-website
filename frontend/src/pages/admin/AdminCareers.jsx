import { useEffect, useState } from 'react'
import { api } from '../../lib/api'

const EMPTY = { title: '', type: 'Internship', location: '', description: '', requirements: '', isOpen: true }
const input = 'w-full rounded border border-slate-300 bg-white px-3.5 py-2.5 text-slate-900'
const ghost = 'btn border border-main/30 px-4 py-2 text-sm text-main hover:bg-main/10'

export default function AdminCareers() {
  const [jobs, setJobs] = useState(null)
  const [form, setForm] = useState(EMPTY)
  const [editId, setEditId] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const load = () =>
    api('/admin/careers').then(setJobs).catch((e) => { setError(e.message); setJobs([]) })

  useEffect(() => { load() }, [])

  const field = (name) => ({
    value: form[name] ?? '',
    onChange: (e) => setForm({ ...form, [name]: e.target.value }),
    'aria-label': name,
    className: input,
  })

  const reset = () => { setForm(EMPTY); setEditId(null); setError('') }

  const save = async (e) => {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      await api(editId ? `/admin/careers/${editId}` : '/admin/careers', {
        method: editId ? 'PATCH' : 'POST',
        body: form,
      })
      reset()
      await load()
    } catch (err) {
      setError(err.message)
    }
    setBusy(false)
  }

  const edit = (job) => {
    setForm({ ...EMPTY, ...job })
    setEditId(job.id)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const remove = async (job) => {
    if (!window.confirm(`Delete "${job.title}"?`)) return
    try {
      await api(`/admin/careers/${job.id}`, { method: 'DELETE' })
      if (editId === job.id) reset()
      await load()
    } catch (err) {
      setError(err.message)
    }
  }

  return (
    <>
      <h1 className="text-3xl font-semibold tracking-tight md:text-4xl">Careers</h1>

      <form onSubmit={save} className="mt-8 grid max-w-2xl gap-4">
        <h2 className="text-xl font-semibold">{editId ? 'Edit position' : 'New position'}</h2>
        <input {...field('title')} required maxLength={120} placeholder="Title" />
        <input {...field('type')} maxLength={40} placeholder="Type, e.g. Internship" />
        <input {...field('location')} maxLength={100} placeholder="Location" />
        <textarea {...field('description')} required rows={6} maxLength={5000} placeholder="Job description" />
        <textarea {...field('requirements')} rows={5} maxLength={5000} placeholder="Requirements" />
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={form.isOpen} onChange={(e) => setForm({ ...form, isOpen: e.target.checked })} />
          Open for applications
        </label>
        {error && <p role="alert" className="font-medium text-danger">{error}</p>}
        <div className="flex gap-3">
          <button type="submit" disabled={busy} className="btn btn-primary">
            {busy ? 'Saving…' : editId ? 'Save changes' : 'Create position'}
          </button>
          {editId && <button type="button" onClick={reset} className={ghost}>Cancel</button>}
        </div>
      </form>

      <div className="mt-10 grid gap-4">
        {jobs === null && <p>Loading…</p>}
        {jobs?.length === 0 && <p className="text-soft">No positions yet.</p>}
        {jobs?.map((job) => (
          <article key={job.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-5">
            <div>
              <h3 className="text-lg font-semibold">{job.title}</h3>
              <p className="text-sm text-soft">{job.type} · {job.isOpen ? 'Open' : 'Closed'}</p>
            </div>
            <div className="flex gap-3">
              <button type="button" onClick={() => edit(job)} className={ghost}>Edit</button>
              <button type="button" onClick={() => remove(job)} className={ghost}>Delete</button>
            </div>
          </article>
        ))}
      </div>
    </>
  )
}