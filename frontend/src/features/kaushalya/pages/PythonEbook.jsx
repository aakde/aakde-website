import { Link } from 'react-router-dom'
import { BASE } from '../../../lib/api'

const BOOK_URL = `${BASE}/api/ebooks/scientific-python/`

export default function PythonEbook() {
  return (
    <main className="mx-auto max-w-3xl px-4 pb-16 pt-24">
      <h1 className="text-3xl font-semibold">Scientific Python and Data Skills</h1>
      <p className="mt-1 text-soft">By Suresh Parit</p>
      <p className="mt-4">30 chapters on Python, NumPy, Matplotlib, SciPy and scientific data analysis.</p>
      <div className="mt-8 flex flex-wrap gap-3">
        <a href={BOOK_URL} className="btn btn-primary">Read book</a>
        <Link to="/services/kaushalya" className="btn border border-accent text-accent">
          Back to Kaushalya
        </Link>
      </div>
    </main>
  )
}