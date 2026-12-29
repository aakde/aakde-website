import { expertise, expertiseIntro } from '../../data'
import SectionHead from '../SectionHead'
import { DASH } from '../ui'

export default function Expertise() {
  return (
    <section id="expertise" data-theme="dark" className="relative overflow-hidden bg-navy py-20 md:py-24 text-main">
      <div aria-hidden="true" data-speed="0.2" className="pointer-events-none absolute -right-40 top-10 h-96 w-96 rounded-full bg-bright/20 blur-3xl will-change-transform" />
      <div className="wrap relative">
        <SectionHead label="Our Expertise" title="Knowledge that informs. Capabilities that deliver.">
          {expertiseIntro}
        </SectionHead>
        <div className={`grid border-y ${DASH} sm:grid-cols-2 lg:grid-cols-4 lg:divide-x lg:divide-dashed lg:divide-main/25`}>
          {expertise.map(({ icon: Icon, tag, title, text }, i) => (
            <article key={title} data-reveal className="p-8 transition-colors hover:bg-main/3 max-lg:border-b max-lg:border-dashed max-lg:border-main/25 max-lg:last:border-b-0 sm:max-lg:nth-3:border-b-0">
              <Icon size={28} strokeWidth={1.6} className="mb-5 text-bright" />
              <p className="mb-2 text-xs font-semibold uppercase tracking-[0.15em] text-soft">{tag}</p>
              <h3 className="mb-2.5 text-lg font-semibold">{title}</h3>
              <p className="text-soft">{text}</p>
            </article>
          ))}
        </div>
      </div>
    </section>
  )
}