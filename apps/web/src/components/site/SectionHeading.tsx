import type { ReactNode } from 'react'
import { cn } from '../../utils/cn'

/** The small label above a section title, set as a soft blue pill. */
export function Eyebrow({ children, className }: { children: ReactNode; className?: string }) {
  return <p className={cn('mb-5 inline-flex rounded-full bg-accent-tint px-3 py-1 text-[13px] font-medium tracking-[-0.005em] text-accent', className)}>{children}</p>
}

export function SectionTitle({ children, lead }: { children: ReactNode; lead?: ReactNode }) {
  return (
    <div data-reveal className="mb-12 max-w-[720px]">
      <h2 className="text-[30px] leading-[1.1] font-medium tracking-[-0.03em] text-balance text-fg sm:text-[40px] lg:text-[48px]">{children}</h2>
      {lead && <p className="mt-5 max-w-[620px] text-[17px] leading-[1.6] text-pretty text-muted">{lead}</p>}
    </div>
  )
}
