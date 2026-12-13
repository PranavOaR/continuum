import { cn } from '../../utils/cn'

/** `sky`: drawn in white, for the website's blue hero and footer. */
export type LogoTone = 'default' | 'sky'

/** A continuous thread through three states: where work started, the handoff point, and where it continues. */
export function LogoMark({ className, tone = 'default' }: { className?: string; tone?: LogoTone }) {
  const isSky = tone === 'sky'
  return (
    <svg viewBox="0 0 32 32" fill="none" aria-hidden className={cn('size-6', className)}>
      <path d="M6 22C6 13 16 11 16 16s10 3 10-6" className={isSky ? 'stroke-white' : 'stroke-fg'} strokeWidth="2.4" strokeLinecap="round" />
      <circle cx="6" cy="22" r="3" className={isSky ? 'fill-transparent stroke-white' : 'fill-bg stroke-fg'} strokeWidth="2" />
      <circle cx="16" cy="16" r="1.9" className={isSky ? 'fill-white' : 'fill-fg'} />
      <circle cx="26" cy="10" r="3.4" className={isSky ? 'fill-white' : 'fill-accent'} />
    </svg>
  )
}

export function Logo({ className, tone = 'default' }: { className?: string; tone?: LogoTone }) {
  return (
    <span className={cn('inline-flex items-center gap-2', className)}>
      <LogoMark tone={tone} />
      <span className={cn('text-[18px] font-medium tracking-[-0.035em] transition-colors', tone === 'sky' ? 'text-white' : 'text-fg')}>continuum</span>
    </span>
  )
}
