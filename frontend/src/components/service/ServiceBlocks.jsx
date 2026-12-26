import { Link } from 'react-router-dom'

const LINE = 'border-slate-200'
const CARD = `rounded-xl border ${LINE} bg-white`

// A highlighted panel (optionally with a list of facts and a button)
export function Feature({
  label,
  title,
  text,
  facts,
  cta,
  to,
  brochureHref,
  brochureLabel = 'Download brochure (PDF)',
  brochureFilename = 'Advanced_Credit_Risk_Analytics_Brochure.pdf',
}) {
  return (
    <div data-reveal className="rounded-xl border border-accent/20 bg-accent/5 p-6 md:px-10 md:py-7">
      <p className="mb-2 text-xs font-semibold uppercase tracking-[0.2em] text-soft">{label}</p>
      <h3 className="text-2xl font-semibold md:text-3xl">{title}</h3>
      <p className="mt-3 max-w-4xl text-soft">{text}</p>
      {facts && (
        <ul className="mt-5 flex flex-wrap gap-x-8 gap-y-2">
          {facts.map((f, idx) => (
            <li key={`${f}-${idx}`} className="flex items-center gap-3 text-sm font-medium">
              <span aria-hidden="true" className="h-2 w-2 shrink-0 bg-bright" />
              {f}
            </li>
          ))}
        </ul>
      )}
      {(to || brochureHref) && (
        <div className="mt-5 flex flex-wrap items-center gap-3">
          {to && (
            <Link to={to} className="btn btn-primary">
              {cta ?? 'Enquire'}
            </Link>
          )}
          {brochureHref && (
            <a
              href={brochureHref}
              download={brochureFilename}
              className="btn border border-accent text-accent hover:bg-accent/5"
            >
              {brochureLabel}
            </a>
          )}
        </div>
      )}
    </div>
  )
}

// A title with rows (supports numbered steps when ordered={true})
export function ListBlock({ title, items, ordered = false }) {
  const ListTag = ordered ? 'ol' : 'ul'
  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_1.4fr]">
      <h3 data-reveal className="text-2xl font-semibold md:text-3xl">
        {title}
      </h3>
      <ListTag className={`border-t ${LINE}`}>
        {items.map((item, idx) => (
          <li key={`${item}-${idx}`} data-reveal className={`flex items-center gap-4 border-b ${LINE} py-4`}>
            {ordered ? (
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-accent/10 text-xs font-semibold text-accent">
                {idx + 1}
              </span>
            ) : (
              <span aria-hidden="true" className="h-2 w-2 shrink-0 bg-bright" />
            )}
            <span className="text-lg">{item}</span>
          </li>
        ))}
      </ListTag>
    </div>
  )
}

// A grid of small cards: items = [{ title, text, meta?, soon?, to?, cta? }]. A card with `to` gets an enquiry link.
export function CardsBlock({ title, text, items }) {
  return (
    <div>
      <div data-reveal className="mb-10 max-w-2xl">
        <h3 className="text-2xl font-semibold md:text-3xl">{title}</h3>
        {text && <p className="mt-3 text-soft">{text}</p>}
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((item) => (
          <article
            key={item.title}
            data-reveal
            className={`flex flex-col ${CARD} p-7 transition-colors hover:border-accent/40`}
          >
            <div className="flex items-start justify-between gap-3">
              <h4 className="font-display text-lg font-semibold text-accent">{item.title}</h4>
              {item.soon && (
                <span className="mt-1 shrink-0 text-[11px] font-semibold uppercase tracking-[0.15em] text-soft">
                  Coming soon
                </span>
              )}
            </div>
            <p className="mt-2 text-soft">{item.text}</p>
            {item.meta && !item.soon && (
              <p className="mt-3 text-xs font-medium uppercase tracking-[0.12em] text-soft">{item.meta}</p>
            )}
            {item.to && (
              <Link
                to={item.to}
                className="mt-auto inline-flex items-center gap-1 pt-5 text-sm font-semibold text-accent hover:underline"
              >
                {item.cta ?? 'Enquire'} <span aria-hidden="true">→</span>
              </Link>
            )}
          </article>
        ))}
      </div>
    </div>
  )
}

// Side-by-side panels for different audiences: items = [{ label, title, text, points, cta, to }]
export function AudienceBlock({ title, text, items }) {
  return (
    <div>
      <div data-reveal className="mb-10 max-w-2xl">
        <h3 className="text-2xl font-semibold md:text-3xl">{title}</h3>
        {text && <p className="mt-3 text-soft">{text}</p>}
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        {items.map((a) => (
          <article key={a.title} data-reveal className={`flex flex-col ${CARD} p-8 md:p-10`}>
            <p className="mb-4 text-xs font-semibold uppercase tracking-[0.2em] text-soft">{a.label}</p>
            <h4 className="font-display text-2xl font-semibold text-accent">{a.title}</h4>
            <p className="mt-3 text-soft">{a.text}</p>
            <ul className="mt-6 grid gap-3">
              {a.points.map((p, idx) => (
                <li key={`${p}-${idx}`} className="flex items-center gap-3">
                  <span aria-hidden="true" className="h-2 w-2 shrink-0 bg-bright" />
                  {p}
                </li>
              ))}
            </ul>
            <div className="mt-auto pt-8">
              <Link to={a.to} className="btn btn-primary">
                {a.cta}
              </Link>
            </div>
          </article>
        ))}
      </div>
    </div>
  )
}