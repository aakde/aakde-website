import { Link } from 'react-router-dom'
import Navbar from '../../../components/Navbar'
import useScrollEffects from '../../../hooks/useScrollEffects'
import { BASE } from '../../../lib/api'

const BOOK_URL = `${BASE}/api/ebooks/scientific-python/`

const UNITS = [
  { name: 'Unit 1: Python, NumPy and Matplotlib', start: 1, chapters: [
    ['introduction-to-python', 'Introduction to Python'],
    ['python-as-a-scientific-calculator', 'Python as a Scientific Calculator'],
    ['data-types-input-output', 'Data Types, Input and Output'],
    ['decision-making', 'Decision Making'],
    ['loops-and-functions', 'Loops and Functions'],
    ['lists-tuples-dictionaries', 'Lists, Tuples and Dictionaries'],
    ['basic-file-handling', 'Basic File Handling'],
    ['numpy-arrays', 'NumPy Arrays'],
    ['numpy-mathematical-numerical-operations', 'NumPy Numerical Operations'],
    ['statistical-operations-numpy', 'Statistics with NumPy'],
    ['linear-spacing-numerical-calculations', 'Linear Spacing and Calculations'],
    ['numpy-scientific-device-data', 'NumPy for Device Data'],
    ['matplotlib-fundamentals', 'Matplotlib Fundamentals'],
    ['scientific-visualization-with-matplotlib', 'Scientific Visualization'],
    ['scientific-data-analysis-and-reporting', 'Data Analysis and Reporting'],
  ] },
  { name: 'Unit 2: Data analysis and SciPy', start: 16, chapters: [
    ['scientific-data-handling', 'Scientific Data Handling'],
    ['importing-and-exporting-data', 'Importing and Exporting Data'],
    ['cleaning-and-organizing-experimental-data', 'Cleaning Experimental Data'],
    ['introduction-to-scipy', 'Introduction to SciPy'],
    ['curve-fitting-with-scipy', 'Curve Fitting'],
    ['interpolation', 'Interpolation'],
    ['numerical-integration-and-differentiation', 'Integration and Differentiation'],
    ['solving-scientific-equations', 'Solving Equations'],
    ['basic-signal-and-data-processing', 'Signal and Data Processing'],
    ['diode-and-zener-diode-data-analysis', 'Diode and Zener Data'],
    ['led-photodiode-solar-cell-data', 'LED, Photodiode and Solar Cell Data'],
    ['semiconductor-material-parameters', 'Semiconductor Parameters'],
    ['mobility-related-data-analysis', 'Mobility Data Analysis'],
    ['error-and-uncertainty-analysis', 'Error and Uncertainty'],
    ['fitting-goodness-of-fit-interpretation', 'Goodness of Fit'],
  ] },
]

export default function PythonEbook() {
  useScrollEffects()

  return (
    <>
      <Navbar />
      <header data-theme="dark" className="bg-navy pb-16 pt-32 text-main">
        <div className="wrap">
          <Link to="/services/kaushalya" className="text-sm text-soft hover:underline">← Kaushalya</Link>
          <h1 className="mt-4 font-display text-4xl font-bold text-accent md:text-5xl">
            Scientific Python and Data Skills
          </h1>
          <p className="mt-3 text-soft">By Suresh Parit · 30 chapters</p>
          <a href={BOOK_URL} className="btn btn-primary mt-8 inline-block">Start reading</a>
        </div>
      </header>

      <main data-theme="light" className="bg-paper py-16 text-main">
        <div className="wrap grid gap-10 md:grid-cols-2">
          {UNITS.map((unit) => (
            <section key={unit.name}>
              <h2 className="text-xl font-semibold">{unit.name}</h2>
              <ol className="mt-4 border-t border-slate-200">
                {unit.chapters.map(([slug, title], i) => {
                  const n = unit.start + i
                  return (
                    <li key={slug} className="border-b border-slate-200">
                      <a href={`${BOOK_URL}ch${String(n).padStart(2, '0')}-${slug}/`} className="flex gap-4 py-3 hover:text-accent">
                        <span className="w-6 shrink-0 text-soft">{n}</span>
                        {title}
                      </a>
                    </li>
                  )
                })}
              </ol>
            </section>
          ))}
        </div>
      </main>
    </>
  )
}