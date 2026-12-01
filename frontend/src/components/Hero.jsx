import { DIGITS } from './ui'

const STAGE_H = 'h-[88svh] min-h-[520px]'

export default function Hero() {
  return (
    <section id="home" data-theme="dark" className={`relative overflow-hidden bg-navy text-main ${STAGE_H}`}>
      {/* Parallax digits */}
      <div
        aria-hidden="true"
        data-speed="0.3"
        className="pointer-events-none absolute inset-x-0 inset-y-[-20%] select-none overflow-hidden break-all font-mono text-[13px] leading-[1.35] tracking-[0.35em] text-white/[0.10] will-change-transform mask-[radial-gradient(75%_85%_at_72%_40%,black,transparent)]"
      >
        {DIGITS}
      </div>

      {/* Main wrapper: Centered as a single block, no longer stretched */}
      <div className={`wrap relative flex flex-col justify-center ${STAGE_H}`}>
        <div>
          <p className="mb-3 animate-[rise_.8s_both] flex items-center gap-3 font-display text-xs font-semibold uppercase tracking-[0.22em] text-main md:text-sm">
            <span aria-hidden="true" className="h-px w-8 bg-main" />
            An intelligence company
          </p>

          <p className="mb-5 animate-[rise_.8s_.08s_both] font-display text-5xl font-bold leading-[1.05] tracking-tight text-accent sm:text-6xl lg:text-7xl">
            AAKDE <span className="ml-2 font-dev">आकडे</span>
          </p>

          <h1 className="animate-[rise_.8s_.16s_both] text-xl font-semibold leading-[1.2] tracking-tight text-soft md:text-2xl">
            Intelligence For Better Decisions
          </h1>
        </div>

        <p className="mt-5 max-w-lg animate-[rise_.8s_.3s_both] text-main md:text-lg">
          Bringing knowledge, technology and expertise together to empower better decisions.
        </p>
      </div>
    </section>
  )
}