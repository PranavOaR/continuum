import { cn } from '../../utils/cn'

const THREAD = 'M6 22C6 13 16 11 16 16s10 3 10-6'

/**
 * A continuous thread through three states: where work started, the handoff point, and where it continues.
 * On hover (or keyboard focus of the link around it) a dot glides along the thread between the ring and the
 * accent dot with a soft accent glow, and both ends breathe. See `.cn-logo` in globals.css.
 */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" fill="none" aria-hidden className={cn('cn-logo-mark size-6 overflow-visible', className)}>
      <path d={THREAD} pathLength={1} className="cn-logo-thread stroke-fg" strokeWidth="2.4" strokeLinecap="round" />
      <path d={THREAD} pathLength={1} className="cn-logo-glow stroke-accent" strokeWidth="2.4" strokeLinecap="round" />
      <circle cx="6" cy="22" r="3" className="cn-logo-start fill-bg stroke-fg" strokeWidth="2" />
      <circle cx="16" cy="16" r="1.9" className="cn-logo-handoff fill-fg" />
      <circle cx="0" cy="0" r="1.9" className="cn-logo-rider fill-accent" />
      <circle cx="26" cy="10" r="3.4" className="cn-logo-end fill-accent" />
    </svg>
  )
}

export function Logo({ className }: { className?: string }) {
  return (
    <span className={cn('cn-logo inline-flex items-center gap-2', className)}>
      <LogoMark />
      <span className="text-[18px] font-medium tracking-[-0.035em] text-fg">continuum</span>
    </span>
  )
}
