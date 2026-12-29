const BOOK_URL = 'https://sureshsigma.github.io/scientific-python-and-data-skills/'

export default function PythonEbook() {
  return (
    <main className="mx-auto max-w-7xl px-4 pb-8 pt-24">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Scientific Python and Data Skills</h1>
          <p className="text-sm text-soft">By Suresh Parit</p>
        </div>
        <a href={BOOK_URL} target="_blank" rel="noopener noreferrer" className="btn btn-primary">
          Open full screen
        </a>
      </div>
      <iframe
        src={BOOK_URL}
        title="Scientific Python and Data Skills e-book"
        className="h-[80vh] w-full rounded-xl border border-slate-200 bg-white"
      />
    </main>
  )
}