import type { ComponentType, CSSProperties } from 'react'
import { cn } from '../../utils/cn'
import { useReducedMotion } from '../../hooks/useReducedMotion'
import { HandoffTransferArt, LocalSwarmArt, RetrievalGraphArt } from './featureArt/motionArt'
import { ChangeScanArt, EvidenceOrbitsArt, MemoryLayersArt } from './featureArt/structureArt'

interface Feature {
  title: string
  body: string
  Art: ComponentType<{ isAnimated: boolean; className?: string }>
}

const FEATURES: readonly Feature[] = [
  {
    title: 'Memory that keeps up with the project.',
    body: 'Decisions, known issues and previous attempts are stored as typed records, layered onto the tasks and files they affect, so nothing important lives only in a chat log.',
    Art: MemoryLayersArt,
  },
  {
    title: 'Every change, accounted for.',
    body: 'Continuum records which files each session touched, what changed, and why it matters to the task, so the next agent starts from the diff, not from a guess.',
    Art: ChangeScanArt,
  },
  {
    title: 'State you can trust.',
    body: 'Each claim carries its evidence: verified by a recorded check, observed from a project change, reported by an agent, or set by you. Tests are never marked passing without a recorded run.',
    Art: EvidenceOrbitsArt,
  },
  {
    title: 'Any agent, one handoff.',
    body: 'Claude Code, Codex, Cursor, Copilot in VS Code and Antigravity CLI all start from the same briefing. The Briefings page shows what each agent was told, task replay shows how a task got here, and continuum why explains any file.',
    Art: HandoffTransferArt,
  },
  {
    title: 'Retrieval that follows the code.',
    body: 'Context is assembled by walking from the task to the files, symbols, decisions and checks it touches, rather than by searching a transcript.',
    Art: RetrievalGraphArt,
  },
  {
    title: 'Local-first by design.',
    body: 'Indexing and retrieval are designed to run on your machine, without mandatory external AI APIs. Your project stays inside the boundary you set.',
    Art: LocalSwarmArt,
  },
]

/** Bento rhythm on wide screens: a wide tile, then a narrow one, alternating sides row by row. */
const WIDE = new Set([0, 3, 4])

export function FeatureList() {
  const isAnimated = !useReducedMotion()
  return (
    <ul className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
      {FEATURES.map(({ title, body, Art }, index) => {
        const isWide = WIDE.has(index)
        return (
          <li
            key={title}
            data-reveal
            style={{ '--reveal-delay': `${(index % 3) * 80}ms` } as CSSProperties}
            className={cn(
              'site-tile flex min-w-0 flex-col gap-8 overflow-hidden p-7 sm:p-8',
              isWide && 'lg:col-span-2 lg:flex-row lg:items-center lg:justify-between lg:gap-12',
            )}
          >
            <div className={cn('min-w-0', isWide && 'lg:max-w-[440px]', 'order-2', isWide && 'lg:order-1')}>
              <h3 className="text-[20px] leading-[1.25] font-medium tracking-[-0.02em] text-balance text-fg sm:text-[22px]">{title}</h3>
              <p className="mt-2.5 text-[15px] leading-[1.6] text-pretty text-muted">{body}</p>
            </div>
            <Art isAnimated={isAnimated} className={cn('order-1 size-28 rounded-2xl shadow-[0_18px_40px_-18px_rgb(40_46_120/0.4)]', isWide && 'lg:order-2 lg:size-44 lg:rounded-3xl')} />
          </li>
        )
      })}
    </ul>
  )
}
